import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import { useUser } from '../../context/UserContext';
import { usePost } from '../../context/PostContext';
import { COLORS } from '../../utils/constants';
import { useShowToast } from '../../hooks/useShowToast';
import Post from '../../components/Post';

interface PostDetailScreenProps {
  route: any;
  navigation: any;
}

const PostDetailScreen: React.FC<PostDetailScreenProps> = ({ route, navigation }) => {
  const { postId } = route.params;
  const { user } = useUser();
  const { addPost } = usePost();
  const showToast = useShowToast();

  const [post, setPost] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  useEffect(() => {
    fetchPost();
  }, [postId]);

  const fetchPost = async () => {
    try {
      const baseUrl = 'https://media-1-aue5.onrender.com';
      const response = await fetch(`${baseUrl}/api/post/${postId}`, {
        credentials: 'include',
      });
      const data = await response.json();
      
      if (response.ok) {
        setPost(data);
      } else {
        showToast('Error', 'Post not found', 'error');
        navigation.goBack();
      }
    } catch (error) {
      console.error('Error fetching post:', error);
      showToast('Error', 'Failed to load post', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleReply = async () => {
    if (!replyText.trim()) {
      showToast('Error', 'Please enter a reply', 'error');
      return;
    }

    setReplying(true);
    try {
      const baseUrl = 'https://media-1-aue5.onrender.com';
      const response = await fetch(`${baseUrl}/api/post/reply/${postId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          text: replyText.trim(),
        }),
      });

      const data = await response.json();
      
      if (response.ok) {
        setPost(data);
        setReplyText('');
        showToast('Success', 'Reply posted!', 'success');
      } else {
        showToast('Error', data.error || 'Failed to post reply', 'error');
      }
    } catch (error) {
      console.error('Error posting reply:', error);
      showToast('Error', 'Failed to post reply', 'error');
    } finally {
      setReplying(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchPost();
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!post) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Post not found</Text>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Post</Text>
        <View style={{ width: 30 }} />
      </View>

      <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Main Post */}
        <Post post={post} />

        {/* Replies Section */}
        <View style={styles.repliesSection}>
          <Text style={styles.repliesTitle}>
            Replies ({post.replies?.length || 0})
          </Text>
          
          {post.replies && post.replies.length > 0 ? (
            post.replies.map((reply: any) => (
              <Post key={reply._id} post={reply} />
            ))
          ) : (
            <View style={styles.noReplies}>
              <Text style={styles.noRepliesText}>No replies yet</Text>
              <Text style={styles.noRepliesSubtext}>Be the first to reply!</Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Reply Input */}
      <View style={styles.replyContainer}>
        <TextInput
          style={styles.replyInput}
          placeholder="Write a reply..."
          placeholderTextColor={COLORS.textGray}
          value={replyText}
          onChangeText={setReplyText}
          multiline
          maxLength={500}
        />
        <TouchableOpacity
          style={[
            styles.replyButton,
            (!replyText.trim() || replying) && styles.replyButtonDisabled,
          ]}
          onPress={handleReply}
          disabled={!replyText.trim() || replying}
        >
          {replying ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.replyButtonText}>Reply</Text>
          )}
        </TouchableOpacity>
      </View>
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
    backgroundColor: COLORS.background,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    padding: 20,
  },
  errorText: {
    fontSize: 18,
    color: COLORS.text,
    marginBottom: 20,
  },
  backButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backIcon: {
    fontSize: 30,
    color: COLORS.text,
    width: 30,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  content: {
    flex: 1,
  },
  repliesSection: {
    borderTopWidth: 8,
    borderTopColor: COLORS.backgroundLight,
    paddingTop: 15,
  },
  repliesTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
    paddingHorizontal: 15,
    marginBottom: 10,
  },
  noReplies: {
    padding: 40,
    alignItems: 'center',
  },
  noRepliesText: {
    fontSize: 16,
    color: COLORS.textGray,
    marginBottom: 5,
  },
  noRepliesSubtext: {
    fontSize: 14,
    color: COLORS.textGray,
  },
  replyContainer: {
    flexDirection: 'row',
    padding: 15,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    alignItems: 'center',
    gap: 10,
  },
  replyInput: {
    flex: 1,
    backgroundColor: COLORS.backgroundLight,
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 15,
    color: COLORS.text,
    maxHeight: 100,
  },
  replyButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  replyButtonDisabled: {
    opacity: 0.5,
  },
  replyButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
});

export default PostDetailScreen;
