import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Alert,
} from 'react-native';
import { useUser } from '../../context/UserContext';
import { useSocket } from '../../context/SocketContext';
import { useWebRTC } from '../../context/WebRTCContext';
import { apiService } from '../../services/api';
import { ENDPOINTS, COLORS } from '../../utils/constants';
import { useShowToast } from '../../hooks/useShowToast';
import { launchImageLibrary, Asset } from 'react-native-image-picker';

interface Message {
  _id: string;
  sender: string;
  text: string;
  img?: string;
  video?: string;
  createdAt: string;
  seen: boolean;
  reactions?: { [userId: string]: string };
  replyTo?: {
    _id: string;
    text: string;
    sender: { name: string };
  };
}

interface ChatScreenProps {
  navigation: any;
  route: any;
}

const ChatScreen: React.FC<ChatScreenProps> = ({ navigation, route }) => {
  const { conversation } = route.params;
  const { user } = useUser();
  const { socket, onlineUsers } = useSocket();
  const { callUser } = useWebRTC();
  const showToast = useShowToast();

  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const messagesEndRef = useRef<FlatList>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  console.log('📱 ChatScreen route.params:', route.params);
  console.log('📱 ChatScreen conversation:', conversation);
  console.log('📱 ChatScreen participants:', conversation?.participants);
  
  const otherUser = conversation?.participants?.[0];
  console.log('📱 ChatScreen otherUser:', otherUser);
  
  const isOnline = onlineUsers?.includes(otherUser?._id);

  // Early return if conversation is not available
  if (!conversation || !otherUser) {
    console.log('❌ Missing conversation or otherUser:', { conversation: !!conversation, otherUser: !!otherUser });
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Conversation not found</Text>
      </View>
    );
  }

  useEffect(() => {
    fetchMessages();
  }, []);

  useEffect(() => {
    if (!socket) return;

    socket.on('newMessage', handleNewMessage);
    socket.on('messagesSeen', handleMessagesSeen);
    socket.on('typing', handleTyping);
    socket.on('stopTyping', handleStopTyping);
    socket.on('messageDeleted', handleMessageDeleted);
    socket.on('reactionAdded', handleReactionAdded);

    return () => {
      socket.off('newMessage', handleNewMessage);
      socket.off('messagesSeen', handleMessagesSeen);
      socket.off('typing', handleTyping);
      socket.off('stopTyping', handleStopTyping);
      socket.off('messageDeleted', handleMessageDeleted);
      socket.off('reactionAdded', handleReactionAdded);
    };
  }, [socket]);

  const fetchMessages = async () => {
    try {
      console.log('📥 Fetching messages for user:', otherUser._id);
      const response = await apiService.get(`${ENDPOINTS.GET_MESSAGES}/${otherUser._id}`);
      console.log('📥 Received response:', response);
      
      // Backend returns { messages: [], hasMore: false }
      const messagesData = response?.messages || response || [];
      console.log('📥 Parsed messages:', messagesData.length, 'messages');
      setMessages(Array.isArray(messagesData) ? messagesData : []);

      // Mark as seen
      if (messagesData && messagesData.length > 0) {
        await apiService.put(`${ENDPOINTS.MARK_MESSAGES_SEEN}/${conversation._id}`);
      }
    } catch (error: any) {
      console.error('❌ Error fetching messages:', error);
      showToast('Error', error.message || 'Failed to load messages', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleNewMessage = (message: Message) => {
    if (message.sender === otherUser._id) {
      setMessages(prev => {
        if (!Array.isArray(prev)) return [message];
        return [...prev, message];
      });
      // Mark as seen immediately
      apiService.put(`${ENDPOINTS.MARK_MESSAGES_SEEN}/${conversation._id}`);
    }
  };

  const handleMessagesSeen = ({ conversationId }: { conversationId: string }) => {
    if (conversation._id === conversationId) {
      setMessages(prev => {
        if (!Array.isArray(prev)) return [];
        return prev.map(msg => ({ ...msg, seen: true }));
      });
    }
  };

  const handleTyping = ({ senderId }: { senderId: string }) => {
    if (senderId === otherUser._id) {
      setIsTyping(true);
    }
  };

  const handleStopTyping = ({ senderId }: { senderId: string }) => {
    if (senderId === otherUser._id) {
      setIsTyping(false);
    }
  };

  const handleMessageDeleted = ({ messageId }: { messageId: string }) => {
    setMessages(prev => {
      if (!Array.isArray(prev)) return [];
      return prev.filter(msg => msg._id !== messageId);
    });
  };

  const handleReactionAdded = ({ messageId, userId, reaction }: any) => {
    setMessages(prev => {
      if (!Array.isArray(prev)) return [];
      return prev.map(msg =>
        msg._id === messageId
          ? { ...msg, reactions: { ...msg.reactions, [userId]: reaction } }
          : msg
      );
    });
  };

  const handleSendMessage = async () => {
    if ((!newMessage.trim() && !imagePreview) || sending) return;

    const messageText = newMessage.trim();
    setNewMessage('');
    setSending(true);

    try {
      const formData = new FormData();
      formData.append('recipientId', otherUser._id);
      
      // Backend expects 'message' not 'text'
      if (messageText) {
        formData.append('message', messageText);
      } else {
        // Always send message field, even if empty for image/video only
        formData.append('message', '');
      }

      if (replyingTo) {
        formData.append('replyTo', replyingTo._id);
      }

      if (imagePreview) {
        const uri = imagePreview;
        const filename = uri.split('/').pop() || 'upload';
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : 'image/jpeg';

        formData.append('file', {
          uri,
          name: filename,
          type,
        } as any);
      }

      console.log('📤 Sending message with data:', {
        recipientId: otherUser._id,
        message: messageText || '(empty)',
        hasFile: !!imagePreview,
        replyTo: replyingTo?._id || 'none'
      });

      const data = await apiService.upload(ENDPOINTS.SEND_MESSAGE, formData);
      console.log('✅ Message sent successfully:', data);

      if (data) {
        setMessages(prev => {
          if (!Array.isArray(prev)) return [data];
          return [...prev, data];
        });
        setImagePreview(null);
        setReplyingTo(null);
      }
    } catch (error: any) {
      console.error('Error sending message:', error);
      showToast('Error', error.message || 'Failed to send message', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleTypingIndicator = (text: string) => {
    setNewMessage(text);

    if (!socket) return;

    if (text.length > 0) {
      socket.emit('typing', { recipientId: otherUser._id });

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('stopTyping', { recipientId: otherUser._id });
      }, 1000);
    } else {
      socket.emit('stopTyping', { recipientId: otherUser._id });
    }
  };

  const handlePickImage = async () => {
    const result = await launchImageLibrary({
      mediaType: 'mixed', // Allow both photos and videos
      quality: 0.8,
      selectionLimit: 1,
    });

    if (result.didCancel) {
      return;
    }

    if (result.errorCode) {
      showToast('Error', result.errorMessage || 'Failed to pick image', 'error');
      return;
    }

    if (result.assets && result.assets[0]) {
      setImagePreview(result.assets[0].uri || '');
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    Alert.alert(
      'Delete Message',
      'Are you sure you want to delete this message?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiService.delete(`/api/message/message/${messageId}`);
              setMessages(prev => {
                if (!Array.isArray(prev)) return [];
                return prev.filter(msg => msg._id !== messageId);
              });
            } catch (error: any) {
              showToast('Error', 'Failed to delete message', 'error');
            }
          },
        },
      ]
    );
  };

  const handleReaction = async (messageId: string, emoji: string) => {
    try {
      await apiService.post(`/api/message/reaction/${messageId}`, { reaction: emoji });
      setSelectedMessage(null);
    } catch (error: any) {
      showToast('Error', 'Failed to add reaction', 'error');
    }
  };

  const handleCallPress = async (type: 'voice' | 'video') => {
    try {
      console.log(`📞 Initiating ${type} call to:`, {
        userId: otherUser._id,
        userName: otherUser.name || otherUser.username,
        callType: type === 'voice' ? 'audio' : 'video'
      });
      
      await callUser(
        otherUser._id,
        otherUser.name || otherUser.username,
        type === 'voice' ? 'audio' : 'video'
      );
      
      console.log('✅ Call initiated, navigating to CallScreen');
      // Navigate to call screen
      navigation.navigate('CallScreen', { userName: otherUser.name || otherUser.username });
    } catch (error: any) {
      console.error('❌ Call failed:', error);
      showToast('Error', 'Failed to start call', 'error');
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderMessage = ({ item }: { item: Message }) => {
    const isMine = item.sender === user?._id;
    const hasReactions = item.reactions && Object.keys(item.reactions).length > 0;

    return (
      <TouchableOpacity
        style={[
          styles.messageContainer,
          isMine ? styles.myMessageContainer : styles.otherMessageContainer,
        ]}
        onLongPress={() => setSelectedMessage(item)}
      >
        {item.replyTo && (
          <View style={styles.replyPreview}>
            <Text style={styles.replyPreviewName}>{item.replyTo.sender.name}</Text>
            <Text style={styles.replyPreviewText} numberOfLines={1}>
              {item.replyTo.text}
            </Text>
          </View>
        )}

        {item.img && (
          <Image source={{ uri: item.img }} style={styles.messageImage} />
        )}

        {item.video && (
          <View style={styles.videoPlaceholder}>
            <Text style={styles.videoIcon}>▶️</Text>
            <Text style={styles.videoText}>Video</Text>
          </View>
        )}

        {item.text && (
          <View
            style={[
              styles.messageBubble,
              isMine ? styles.myMessageBubble : styles.otherMessageBubble,
            ]}
          >
            <Text style={[styles.messageText, isMine && styles.myMessageText]}>
              {item.text}
            </Text>
            <View style={styles.messageFooter}>
              <Text style={[styles.messageTime, isMine && styles.myMessageTime]}>
                {formatTime(item.createdAt)}
              </Text>
              {isMine && (
                <Text style={styles.seenIndicator}>{item.seen ? '✓✓' : '✓'}</Text>
              )}
            </View>
          </View>
        )}

        {hasReactions && (
          <View style={styles.reactionsContainer}>
            {Object.entries(item.reactions || {}).map(([userId, emoji]) => (
              <Text key={userId} style={styles.reactionEmoji}>
                {emoji}
              </Text>
            ))}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>

        {otherUser?.profilePic ? (
          <Image source={{ uri: otherUser.profilePic }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder]}>
            <Text style={styles.avatarText}>
              {otherUser?.name?.[0]?.toUpperCase() || '?'}
            </Text>
          </View>
        )}

        <View style={styles.headerInfo}>
          <Text style={styles.headerName}>{otherUser?.name || 'Unknown'}</Text>
          {isTyping ? (
            <Text style={styles.typingIndicator}>typing...</Text>
          ) : (
            <Text style={styles.onlineStatus}>{isOnline ? 'Online' : 'Offline'}</Text>
          )}
        </View>

        {/* Call Buttons */}
        <TouchableOpacity onPress={() => handleCallPress('voice')} style={styles.callButton}>
          <Text style={styles.callIcon}>📞</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => handleCallPress('video')} style={styles.callButton}>
          <Text style={styles.callIcon}>📹</Text>
        </TouchableOpacity>
      </View>

      {/* Messages List */}
      <FlatList
        ref={messagesEndRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={(item) => item._id}
        contentContainerStyle={styles.messagesList}
        onContentSizeChange={() => messagesEndRef.current?.scrollToEnd()}
        onLayout={() => messagesEndRef.current?.scrollToEnd()}
      />

      {/* Reply Preview */}
      {replyingTo && (
        <View style={styles.replyContainer}>
          <View style={styles.replyContent}>
            <Text style={styles.replyLabel}>Replying to:</Text>
            <Text style={styles.replyText} numberOfLines={1}>
              {replyingTo.text}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setReplyingTo(null)}>
            <Text style={styles.replyCancel}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Image Preview */}
      {imagePreview && (
        <View style={styles.imagePreviewContainer}>
          <Image source={{ uri: imagePreview }} style={styles.imagePreviewImage} />
          <TouchableOpacity
            style={styles.imagePreviewClose}
            onPress={() => setImagePreview(null)}
          >
            <Text style={styles.imagePreviewCloseText}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Input */}
      <View style={styles.inputContainer}>
        <TouchableOpacity onPress={handlePickImage} style={styles.attachButton}>
          <Text style={styles.attachIcon}>📎</Text>
        </TouchableOpacity>

        <TextInput
          style={styles.input}
          placeholder="Type a message..."
          placeholderTextColor={COLORS.textGray}
          value={newMessage}
          onChangeText={handleTypingIndicator}
          multiline
        />

        <TouchableOpacity
          style={[
            styles.sendButton,
            (!newMessage.trim() && !imagePreview || sending) && styles.sendButtonDisabled,
          ]}
          onPress={handleSendMessage}
          disabled={(!newMessage.trim() && !imagePreview) || sending}
        >
          {sending ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.sendButtonText}>Send</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Message Actions Modal */}
      <Modal
        visible={!!selectedMessage}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedMessage(null)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSelectedMessage(null)}
        >
          <View style={styles.messageActionsModal}>
            <Text style={styles.modalTitle}>Message Actions</Text>

            <TouchableOpacity
              style={styles.modalAction}
              onPress={() => {
                setReplyingTo(selectedMessage);
                setSelectedMessage(null);
              }}
            >
              <Text style={styles.modalActionText}>💬 Reply</Text>
            </TouchableOpacity>

            <View style={styles.reactionsRow}>
              {['❤️', '😂', '👍', '😮', '😢', '🔥'].map(emoji => (
                <TouchableOpacity
                  key={emoji}
                  onPress={() => handleReaction(selectedMessage!._id, emoji)}
                  style={styles.reactionButton}
                >
                  <Text style={styles.reactionButtonText}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {selectedMessage?.sender === user?._id && (
              <TouchableOpacity
                style={[styles.modalAction, styles.deleteAction]}
                onPress={() => {
                  setSelectedMessage(null);
                  handleDeleteMessage(selectedMessage!._id);
                }}
              >
                <Text style={[styles.modalActionText, styles.deleteActionText]}>
                  🗑️ Delete
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.modalCancel}
              onPress={() => setSelectedMessage(null)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: {
    marginRight: 10,
  },
  backArrow: {
    fontSize: 24,
    color: COLORS.text,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  avatarPlaceholder: {
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerInfo: {
    flex: 1,
  },
  headerName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  typingIndicator: {
    fontSize: 12,
    color: COLORS.primary,
    fontStyle: 'italic',
  },
  onlineStatus: {
    fontSize: 12,
    color: COLORS.textGray,
  },
  callButton: {
    marginLeft: 15,
  },
  callIcon: {
    fontSize: 24,
  },
  messagesList: {
    padding: 15,
  },
  messageContainer: {
    marginBottom: 12,
  },
  myMessageContainer: {
    alignItems: 'flex-end',
  },
  otherMessageContainer: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '75%',
    padding: 12,
    borderRadius: 16,
  },
  myMessageBubble: {
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
  },
  otherMessageBubble: {
    backgroundColor: COLORS.backgroundLight,
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 15,
    color: COLORS.text,
  },
  myMessageText: {
    color: '#FFFFFF',
  },
  messageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
  },
  messageTime: {
    fontSize: 11,
    color: COLORS.textGray,
  },
  myMessageTime: {
    color: 'rgba(255, 255, 255, 0.7)',
  },
  seenIndicator: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
    marginLeft: 4,
  },
  replyPreview: {
    backgroundColor: COLORS.backgroundLight,
    padding: 8,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
    marginBottom: 4,
    borderRadius: 8,
  },
  replyPreviewName: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 2,
  },
  replyPreviewText: {
    fontSize: 12,
    color: COLORS.textGray,
  },
  messageImage: {
    width: 200,
    height: 200,
    borderRadius: 12,
    marginBottom: 4,
  },
  videoPlaceholder: {
    width: 200,
    height: 200,
    backgroundColor: COLORS.backgroundLight,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  videoIcon: {
    fontSize: 48,
  },
  videoText: {
    fontSize: 14,
    color: COLORS.text,
    marginTop: 8,
  },
  reactionsContainer: {
    flexDirection: 'row',
    marginTop: 4,
  },
  reactionEmoji: {
    fontSize: 16,
    marginRight: 4,
  },
  replyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    backgroundColor: COLORS.backgroundLight,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  replyContent: {
    flex: 1,
  },
  replyLabel: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  replyText: {
    fontSize: 14,
    color: COLORS.text,
  },
  replyCancel: {
    fontSize: 20,
    color: COLORS.textGray,
    padding: 5,
  },
  imagePreviewContainer: {
    padding: 10,
    backgroundColor: COLORS.backgroundLight,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  imagePreviewImage: {
    width: 100,
    height: 100,
    borderRadius: 8,
  },
  imagePreviewClose: {
    position: 'absolute',
    top: 15,
    right: 15,
    backgroundColor: COLORS.background,
    borderRadius: 15,
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imagePreviewCloseText: {
    fontSize: 16,
    color: COLORS.text,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.backgroundLight,
  },
  attachButton: {
    marginRight: 10,
  },
  attachIcon: {
    fontSize: 24,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 8,
    color: COLORS.text,
    marginRight: 10,
    maxHeight: 100,
  },
  sendButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  messageActionsModal: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 20,
    textAlign: 'center',
  },
  modalAction: {
    padding: 15,
    borderRadius: 10,
    backgroundColor: COLORS.backgroundLight,
    marginBottom: 10,
  },
  modalActionText: {
    fontSize: 16,
    color: COLORS.text,
    textAlign: 'center',
  },
  deleteAction: {
    backgroundColor: COLORS.error + '20',
  },
  deleteActionText: {
    color: COLORS.error,
  },
  reactionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 10,
    padding: 10,
  },
  reactionButton: {
    padding: 8,
  },
  reactionButtonText: {
    fontSize: 24,
  },
  modalCancel: {
    padding: 15,
    borderRadius: 10,
    backgroundColor: COLORS.textGray + '30',
  },
  modalCancelText: {
    fontSize: 16,
    color: COLORS.text,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 16,
    color: COLORS.error,
    textAlign: 'center',
  },
});

export default ChatScreen;
