import React, { useState, useEffect, useRef } from 'react';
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
} from 'react-native';
import { useUser } from '../../context/UserContext';
import { useSocket } from '../../context/SocketContext';
import { apiService } from '../../services/api';
import { ENDPOINTS, COLORS } from '../../utils/constants';
import { useShowToast } from '../../hooks/useShowToast';

interface Conversation {
  _id: string;
  participants: any[];
  lastMessage: any;
  updatedAt: string;
}

interface Message {
  _id: string;
  sender: string;
  text: string;
  createdAt: string;
  seen: boolean;
}

const MessagesScreen = ({ navigation }: any) => {
  const { user } = useUser();
  const { socket } = useSocket();
  const showToast = useShowToast();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  const messagesEndRef = useRef<FlatList>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    fetchConversations();
  }, []);

  useEffect(() => {
    if (!socket) return;

    socket.on('newMessage', handleNewMessage);
    socket.on('messagesSeen', handleMessagesSeen);
    socket.on('typing', handleTyping);
    socket.on('stopTyping', handleStopTyping);

    return () => {
      socket.off('newMessage', handleNewMessage);
      socket.off('messagesSeen', handleMessagesSeen);
      socket.off('typing', handleTyping);
      socket.off('stopTyping', handleStopTyping);
    };
  }, [socket, selectedConversation]);

  const fetchConversations = async () => {
    try {
      console.log('📥 Fetching conversations...');
      const data = await apiService.get(ENDPOINTS.GET_CONVERSATIONS);
      console.log('📥 Conversations response:', data);
      const convos = data.conversations || data || [];
      console.log('📥 Parsed conversations:', convos.length, 'conversations');
      if (convos.length > 0) {
        console.log('📥 First conversation sample:', JSON.stringify(convos[0], null, 2));
      }
      setConversations(convos);
    } catch (error: any) {
      console.error('❌ Error fetching conversations:', error);
      showToast('Error', error.message || 'Failed to load conversations', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchMessages = async (conversationId: string) => {
    try {
      const data = await apiService.get(`${ENDPOINTS.GET_MESSAGES}/${conversationId}`);
      setMessages(data || []);
      
      // Mark messages as seen
      if (data && data.length > 0) {
        await apiService.put(`${ENDPOINTS.MARK_MESSAGES_SEEN}/${conversationId}`);
      }
    } catch (error: any) {
      console.error('Error fetching messages:', error);
      showToast('Error', error.message || 'Failed to load messages', 'error');
    }
  };

  const handleNewMessage = (message: Message) => {
    if (!selectedConversation) return;

    const otherParticipant = selectedConversation.participants[0];
    if (message.sender === otherParticipant._id) {
      setMessages(prev => [...prev, message]);
      // Mark as seen immediately
      apiService.put(`${ENDPOINTS.MARK_MESSAGES_SEEN}/${selectedConversation._id}`);
    }
  };

  const handleMessagesSeen = ({ conversationId }: { conversationId: string }) => {
    if (selectedConversation?._id === conversationId) {
      setMessages(prev =>
        prev.map(msg => ({ ...msg, seen: true }))
      );
    }
  };

  const handleTyping = ({ senderId }: { senderId: string }) => {
    if (selectedConversation?.participants[0]?._id === senderId) {
      setIsTyping(true);
    }
  };

  const handleStopTyping = ({ senderId }: { senderId: string }) => {
    if (selectedConversation?.participants[0]?._id === senderId) {
      setIsTyping(false);
    }
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim() || !selectedConversation || sending) return;

    const messageText = newMessage.trim();
    setNewMessage('');
    setSending(true);

    try {
      const data = await apiService.post(ENDPOINTS.SEND_MESSAGE, {
        recipientId: selectedConversation.participants[0]._id,
        text: messageText,
      });

      if (data) {
        setMessages(prev => [...prev, data]);
        // Update conversation list
        setConversations(prev =>
          prev.map(conv =>
            conv._id === selectedConversation._id
              ? { ...conv, lastMessage: data, updatedAt: data.createdAt }
              : conv
          )
        );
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

    if (!socket || !selectedConversation) return;

    const recipientId = selectedConversation.participants[0]._id;

    if (text.length > 0) {
      socket.emit('typing', { recipientId });

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('stopTyping', { recipientId });
      }, 1000);
    } else {
      socket.emit('stopTyping', { recipientId });
    }
  };

  const handleConversationPress = (conversation: Conversation) => {
    console.log('📱 Opening chat with conversation:', JSON.stringify(conversation, null, 2));
    navigation.navigate('ChatScreen', { conversation });
  };

  const handleBackPress = () => {
    setSelectedConversation(null);
    setMessages([]);
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderConversation = ({ item }: { item: Conversation }) => {
    const otherUser = item.participants[0];
    const isUnread = item.lastMessage && !item.lastMessage.seen && item.lastMessage.sender !== user?._id;

    return (
      <TouchableOpacity
        style={[styles.conversationItem, isUnread && styles.unreadConversation]}
        onPress={() => handleConversationPress(item)}
      >
        {otherUser?.profilePic ? (
          <Image source={{ uri: otherUser.profilePic }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder]}>
            <Text style={styles.avatarText}>
              {otherUser?.name?.[0]?.toUpperCase() || '?'}
            </Text>
          </View>
        )}

        <View style={styles.conversationDetails}>
          <View style={styles.conversationHeader}>
            <Text style={styles.conversationName}>{otherUser?.name || 'Unknown'}</Text>
            {item.lastMessage && (
              <Text style={styles.conversationTime}>
                {formatTime(item.lastMessage.createdAt)}
              </Text>
            )}
          </View>
          <Text
            style={[styles.lastMessage, isUnread && styles.unreadMessage]}
            numberOfLines={1}
          >
            {item.lastMessage?.text || 'No messages yet'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderMessage = ({ item }: { item: Message }) => {
    const isMine = item.sender === user?._id;

    return (
      <View
        style={[
          styles.messageContainer,
          isMine ? styles.myMessageContainer : styles.otherMessageContainer,
        ]}
      >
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
              <Text style={styles.seenIndicator}>
                {item.seen ? '✓✓' : '✓'}
              </Text>
            )}
          </View>
        </View>
      </View>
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
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Messages</Text>
      </View>

      <FlatList
        data={conversations}
        renderItem={renderConversation}
        keyExtractor={(item) => item._id}
        contentContainerStyle={styles.conversationsList}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>💬</Text>
            <Text style={styles.emptyText}>No conversations yet</Text>
            <Text style={styles.emptySubtext}>
              Start chatting with your friends!
            </Text>
          </View>
        }
      />
    </View>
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
    backgroundColor: COLORS.background,
  },
  header: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  conversationsList: {
    paddingBottom: 20,
  },
  conversationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  unreadConversation: {
    backgroundColor: COLORS.backgroundLight,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 12,
  },
  avatarPlaceholder: {
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  conversationDetails: {
    flex: 1,
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  conversationName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  conversationTime: {
    fontSize: 12,
    color: COLORS.textGray,
  },
  lastMessage: {
    fontSize: 14,
    color: COLORS.textGray,
  },
  unreadMessage: {
    fontWeight: 'bold',
    color: COLORS.text,
  },
  emptyContainer: {
    padding: 60,
    alignItems: 'center',
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 20,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 10,
  },
  emptySubtext: {
    fontSize: 14,
    color: COLORS.textGray,
    textAlign: 'center',
  },
  chatHeader: {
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
  chatAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  chatHeaderInfo: {
    flex: 1,
  },
  chatHeaderName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  typingIndicator: {
    fontSize: 12,
    color: COLORS.primary,
    fontStyle: 'italic',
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
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.backgroundLight,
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
});

export default MessagesScreen;
