import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Image,
  RefreshControl,
} from 'react-native';
import { useUser } from '../../context/UserContext';
import { usePost } from '../../context/PostContext';
import { apiService } from '../../services/api';
import { COLORS } from '../../utils/constants';
import { useShowToast } from '../../hooks/useShowToast';
import Post from '../../components/Post';

interface UserProfileScreenProps {
  route: any;
  navigation: any;
}

const UserProfileScreen: React.FC<UserProfileScreenProps> = ({ route, navigation }) => {
  const { username: usernameParam } = route.params;
  const { user: currentUser } = useUser();
  
  // If username is 'self', use current user's username
  const username = usernameParam === 'self' ? currentUser?.username : usernameParam;
  const { addPost } = usePost();
  const showToast = useShowToast();

  const [profileUser, setProfileUser] = useState<any>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [comments, setComments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'posts' | 'replies'>('posts');
  const [following, setFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);

  useEffect(() => {
    fetchUserProfile();
    fetchUserPosts();
  }, [username]);

  const fetchUserProfile = async () => {
    try {
      const baseUrl = 'https://media-1-aue5.onrender.com';
      const response = await fetch(`${baseUrl}/api/user/getUserPro/${username}`, {
        credentials: 'include',
      });
      const data = await response.json();
      
      if (response.ok) {
        setProfileUser(data);
        // Check if current user is following this profile
        setFollowing(data.followers?.includes(currentUser?._id));
      }
    } catch (error) {
      console.error('Error fetching user profile:', error);
      showToast('Error', 'Failed to load profile', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchUserPosts = async () => {
    try {
      const baseUrl = 'https://media-1-aue5.onrender.com';
      const response = await fetch(`${baseUrl}/api/post/user/${username}`, {
        credentials: 'include',
      });
      const data = await response.json();
      
      if (response.ok) {
        setPosts(data.posts || []);
      }
    } catch (error) {
      console.error('Error fetching user posts:', error);
    }
  };

  const fetchUserComments = async () => {
    try {
      const baseUrl = 'https://media-1-aue5.onrender.com';
      const response = await fetch(`${baseUrl}/api/post/comments/user/${username}`, {
        credentials: 'include',
      });
      const data = await response.json();
      
      if (response.ok) {
        setComments(data.comments || []);
      }
    } catch (error) {
      console.error('Error fetching user comments:', error);
    }
  };

  const handleFollow = async () => {
    if (!profileUser) return;
    
    setFollowLoading(true);
    try {
      const baseUrl = 'https://media-1-aue5.onrender.com';
      const response = await fetch(`${baseUrl}/api/user/follow/${profileUser._id}`, {
        method: 'PUT',
        credentials: 'include',
      });
      const data = await response.json();
      
      if (response.ok) {
        setFollowing(!following);
        setProfileUser({
          ...profileUser,
          followers: following 
            ? profileUser.followers.filter((id: string) => id !== currentUser?._id)
            : [...(profileUser.followers || []), currentUser?._id]
        });
        showToast('Success', following ? 'Unfollowed' : 'Followed', 'success');
      }
    } catch (error) {
      console.error('Error following user:', error);
      showToast('Error', 'Failed to follow/unfollow', 'error');
    } finally {
      setFollowLoading(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchUserProfile();
    if (activeTab === 'posts') {
      fetchUserPosts();
    } else {
      fetchUserComments();
    }
  };

  const handleTabChange = (tab: 'posts' | 'replies') => {
    setActiveTab(tab);
    if (tab === 'replies' && comments.length === 0) {
      fetchUserComments();
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!profileUser) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>User not found</Text>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isOwnProfile = currentUser?._id === profileUser._id;

  return (
    <View style={styles.container}>
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Profile Header */}
        <View style={styles.header}>
          <View style={styles.profileInfo}>
            {profileUser.profilePic ? (
              <Image 
                source={{ uri: profileUser.profilePic }} 
                style={styles.avatar}
              />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Text style={styles.avatarText}>
                  {profileUser.name?.[0]?.toUpperCase() || '?'}
                </Text>
              </View>
            )}
            
            <View style={styles.userInfo}>
              <Text style={styles.name}>{profileUser.name}</Text>
              <Text style={styles.username}>@{profileUser.username}</Text>
            </View>
          </View>

          {profileUser.bio && (
            <Text style={styles.bio}>{profileUser.bio}</Text>
          )}

          <View style={styles.stats}>
            <View style={styles.stat}>
              <Text style={styles.statNumber}>
                {profileUser.followers?.length || 0}
              </Text>
              <Text style={styles.statLabel}>Followers</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statNumber}>
                {profileUser.following?.length || 0}
              </Text>
              <Text style={styles.statLabel}>Following</Text>
            </View>
          </View>

          {!isOwnProfile && (
            <TouchableOpacity
              style={[
                styles.followButton,
                following && styles.followingButton,
              ]}
              onPress={handleFollow}
              disabled={followLoading}
            >
              {followLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.followButtonText}>
                  {following ? 'Following' : 'Follow'}
                </Text>
              )}
            </TouchableOpacity>
          )}

          {isOwnProfile && (
            <TouchableOpacity
              style={styles.editButton}
              onPress={() => navigation.navigate('EditProfile')}
            >
              <Text style={styles.editButtonText}>Edit Profile</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Tabs */}
        <View style={styles.tabs}>
          <TouchableOpacity
            style={[
              styles.tab,
              activeTab === 'posts' && styles.activeTab,
            ]}
            onPress={() => handleTabChange('posts')}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === 'posts' && styles.activeTabText,
              ]}
            >
              Posts
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.tab,
              activeTab === 'replies' && styles.activeTab,
            ]}
            onPress={() => handleTabChange('replies')}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === 'replies' && styles.activeTabText,
              ]}
            >
              Replies
            </Text>
          </TouchableOpacity>
        </View>

        {/* Posts/Replies List */}
        <View style={styles.content}>
          {activeTab === 'posts' ? (
            posts.length > 0 ? (
              posts.map((post) => <Post key={post._id} post={post} />)
            ) : (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No posts yet</Text>
              </View>
            )
          ) : (
            comments.length > 0 ? (
              comments.map((comment) => <Post key={comment._id} post={comment} />)
            ) : (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No replies yet</Text>
              </View>
            )
          )}
        </View>
      </ScrollView>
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
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  profileInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginRight: 15,
  },
  avatarPlaceholder: {
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: 'bold',
  },
  userInfo: {
    flex: 1,
  },
  name: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 4,
  },
  username: {
    fontSize: 16,
    color: COLORS.textGray,
  },
  bio: {
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 15,
    lineHeight: 20,
  },
  stats: {
    flexDirection: 'row',
    marginBottom: 15,
  },
  stat: {
    marginRight: 30,
  },
  statNumber: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  statLabel: {
    fontSize: 14,
    color: COLORS.textGray,
  },
  followButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  followingButton: {
    backgroundColor: COLORS.backgroundLight,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  followButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  editButton: {
    backgroundColor: COLORS.backgroundLight,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  editButtonText: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: 'bold',
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  tab: {
    flex: 1,
    paddingVertical: 15,
    alignItems: 'center',
  },
  activeTab: {
    borderBottomWidth: 2,
    borderBottomColor: COLORS.primary,
  },
  tabText: {
    fontSize: 16,
    color: COLORS.textGray,
    fontWeight: '600',
  },
  activeTabText: {
    color: COLORS.primary,
  },
  content: {
    paddingBottom: 20,
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: COLORS.textGray,
  },
});

export default UserProfileScreen;
