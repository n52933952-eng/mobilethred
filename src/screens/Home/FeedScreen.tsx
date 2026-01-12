import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { usePost } from '../../context/PostContext';
import { useUser } from '../../context/UserContext';
import { useSocket } from '../../context/SocketContext';
import { apiService } from '../../services/api';
import { ENDPOINTS, COLORS } from '../../utils/constants';
import { useShowToast } from '../../hooks/useShowToast';
import Post from '../../components/Post';

interface AvailableUser {
  _id: string;
  name: string;
  username: string;
  profilePic?: string;
}

const FeedScreen = ({ navigation }: any) => {
  const { posts, setPosts } = usePost();
  const { user, setUser } = useUser();
  const { socket, onlineUsers } = useSocket();
  const showToast = useShowToast();
  
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showChessModal, setShowChessModal] = useState(false);
  const [availableUsers, setAvailableUsers] = useState<AvailableUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [incomingChallenge, setIncomingChallenge] = useState<any>(null);

  // Debug user state
  useEffect(() => {
    console.log('👤 Current user:', user ? `${user.username} (${user._id})` : 'Not logged in');
  }, [user]);

  useEffect(() => {
    fetchFeed();
    
    // Safety timeout - if loading takes more than 10 seconds, stop loading
    const timeout = setTimeout(() => {
      if (loading) {
        console.warn('⚠️ Feed fetch timeout - stopping loading spinner');
        setLoading(false);
        setPosts([]);
        showToast('Warning', 'Feed took too long to load', 'warning');
      }
    }, 10000);
    
    return () => clearTimeout(timeout);
  }, []);

  // Listen for chess challenges and acceptances
  useEffect(() => {
    if (!socket) {
      console.log('⚠️ [FeedScreen] Socket not available, skipping chess listeners setup');
      return;
    }

    const handleChessChallenge = (data: any) => {
      console.log('♟️ [FeedScreen] Received chess challenge:', data);
      console.log('♟️ [FeedScreen] My user ID:', user?._id);
      console.log('♟️ [FeedScreen] Challenge to:', data.to);
      if (data.to === user?._id) {
        setIncomingChallenge(data);
        showToast(
          'Chess Challenge!',
          `${data.fromName} challenged you to chess!`,
          'info'
        );
      }
    };

    const handleAcceptChessChallenge = (data: any) => {
      console.log('✅ [FeedScreen] Challenge accepted event received:', data);
      console.log('✅ [FeedScreen] My user ID:', user?._id);
      console.log('✅ [FeedScreen] Your color:', data.yourColor);
      console.log('✅ [FeedScreen] Opponent ID:', data.opponentId);
      console.log('✅ [FeedScreen] Room ID:', data.roomId);
      
      // Backend sends yourColor to identify if we're challenger (white) or accepter (black)
      // Only challenger should navigate from here (accepter navigates immediately when accepting)
      if (data.yourColor === 'white') {
        console.log('✅ [FeedScreen] I am the challenger (white)! Navigating to game...');
        showToast('Challenge Accepted', 'Game starting!', 'success');
        navigation.navigate('ChessGame', { 
          roomId: data.roomId, 
          color: 'white',
          opponentId: data.opponentId 
        });
      } else {
        console.log('⚠️ [FeedScreen] I am the accepter (black), already navigated');
      }
    };

    console.log('🔧 [FeedScreen] Setting up chess listeners with socketService');
    socket.on('chessChallenge', handleChessChallenge);
    socket.on('acceptChessChallenge', handleAcceptChessChallenge);

    return () => {
      console.log('🧹 [FeedScreen] Cleaning up chess listeners');
      socket.off('chessChallenge', handleChessChallenge);
      socket.off('acceptChessChallenge', handleAcceptChessChallenge);
    };
  }, [socket, user, navigation]);

  const fetchFeed = async () => {
    try {
      console.log('📡 Fetching feed...');
      const data = await apiService.get(ENDPOINTS.GET_FEED);
      console.log('✅ Feed data received:', data?.length || 0, 'posts');
      // Ensure data is an array
      const postsArray = Array.isArray(data) ? data : [];
      setPosts(postsArray);
    } catch (error: any) {
      console.error('❌ Error fetching feed:', error);
      console.error('Error details:', error.message);
      showToast('Error', error.message || 'Failed to load feed', 'error');
      // Set empty array so feed shows empty state instead of spinning forever
      setPosts([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchFeed();
  };

  const fetchAvailableUsers = async () => {
    if (!user) return;

    setLoadingUsers(true);
    try {
      const baseUrl = 'https://media-1-aue5.onrender.com';
      
      // Get unique user IDs from both followers and following
      const allConnectionIds = [
        ...(user.following || []),
        ...(user.followers || []),
      ].filter((id: any) => {
        const idStr = id?.toString().trim();
        if (!idStr || idStr.length !== 24) return false;
        return /^[0-9a-fA-F]{24}$/.test(idStr);
      });

      const uniqueIds = [...new Set(allConnectionIds.map((id: any) => id.toString()))];

      if (uniqueIds.length === 0) {
        console.log('♟️ No users in following/followers');
        setAvailableUsers([]);
        return;
      }

      console.log(`♟️ Fetching ${uniqueIds.length} users for online check`);

      // Fetch all users in parallel
      const userPromises = uniqueIds.map(async (userId) => {
        try {
          const res = await fetch(`${baseUrl}/api/user/getUserPro/${userId}`, {
            credentials: 'include',
          });

          if (res.ok) {
            const userData = await res.json();
            if (userData && userData._id) {
              return userData;
            }
          }
        } catch (err) {
          console.warn(`⚠️ Error fetching user ${userId}:`, err);
        }
        return null;
      });

      const allUsers = (await Promise.all(userPromises)).filter((u) => u !== null);

      console.log('🔍 Debug onlineUsers:', {
        isArray: Array.isArray(onlineUsers),
        length: onlineUsers?.length,
        sample: onlineUsers?.[0],
        allOnlineUsers: onlineUsers,
      });

      console.log('🔍 Debug allUsers fetched:', {
        count: allUsers.length,
        userIds: allUsers.map((u: any) => u._id),
      });

      // Filter to only online users (not self)
      const onlineAvailableUsers = allUsers.filter((u: any) => {
        if (!onlineUsers || !Array.isArray(onlineUsers)) {
          console.warn('❌ onlineUsers is not an array:', onlineUsers);
          return false;
        }

        const userIdStr = u._id?.toString();
        const currentUserIdStr = user._id?.toString();

        if (!userIdStr || !currentUserIdStr) {
          return false;
        }

        // Check if user is online
        const isOnline = onlineUsers.some((online: any) => {
          let onlineUserId = null;
          if (typeof online === 'object' && online !== null) {
            onlineUserId = online.userId?.toString() || online.toString();
          } else {
            onlineUserId = online?.toString();
          }
          const matches = onlineUserId === userIdStr;
          if (matches) {
            console.log(`✅ User ${u.username} (${userIdStr}) is online!`);
          }
          return matches;
        });

        const isNotSelf = userIdStr !== currentUserIdStr;

        console.log(`🔍 User ${u.username}:`, {
          userId: userIdStr,
          isOnline,
          isNotSelf,
          willInclude: isOnline && isNotSelf,
        });

        return isOnline && isNotSelf;
      });

      console.log(`✅ Found ${onlineAvailableUsers.length} online users`);
      setAvailableUsers(onlineAvailableUsers);
    } catch (error) {
      console.error('Error fetching available users:', error);
      showToast('Error', 'Failed to fetch users', 'error');
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleOpenChessModal = () => {
    setShowChessModal(true);
    fetchAvailableUsers();
  };

  const handleSendChallenge = (opponent: AvailableUser) => {
    if (!socket) {
      showToast('Error', 'Not connected to server', 'error');
      return;
    }

    // Send challenge via Socket.IO (same as web version)
    socket.emit('chessChallenge', {
      from: user?._id,
      to: opponent._id,
      fromName: user?.name,
      fromUsername: user?.username,
      fromProfilePic: user?.profilePic || '',
    });

    showToast('Success', `Challenge sent to ${opponent.name}!`, 'success');
    setShowChessModal(false);
  };

  const handleAcceptChallenge = () => {
    if (!socket || !incomingChallenge) return;

    console.log('✅ [FeedScreen] Accepting challenge from:', incomingChallenge.from);
    console.log('✅ [FeedScreen] My user ID:', user?._id);

    // Generate room ID (same format as web version)
    const roomId = `chess_${incomingChallenge.from}_${user?._id}_${Date.now()}`;
    
    console.log('✅ [FeedScreen] Generated roomId:', roomId);
    console.log('✅ [FeedScreen] Emitting acceptChessChallenge event...');

    // Emit accept event via Socket.IO (same as web version)
    socket.emit('acceptChessChallenge', {
      from: user?._id,
      to: incomingChallenge.from,
      roomId: roomId,
    });

    // Navigate to game (accepter is always black)
    console.log('✅ [FeedScreen] Navigating to game as BLACK (accepter)');
    navigation.navigate('ChessGame', { 
      roomId: roomId,
      color: 'black',
      opponentId: incomingChallenge.from
    });
    
    setIncomingChallenge(null);
    showToast('Success', 'Challenge accepted!', 'success');
  };

  const handleDeclineChallenge = () => {
    if (!socket || !incomingChallenge) return;

    // Emit decline event via Socket.IO (same as web version)
    socket.emit('declineChessChallenge', {
      from: user?._id,
      to: incomingChallenge.from,
    });

    setIncomingChallenge(null);
    showToast('Info', 'Challenge declined', 'info');
  };

  const handleLogout = async () => {
    try {
      console.log('🚪 Logging out...');
      // Clear socket connection
      if (socket) {
        socket.disconnect();
      }
      // Clear user data from AsyncStorage
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      await AsyncStorage.removeItem('USER');
      await AsyncStorage.removeItem('TOKEN');
      // Clear user state
      setUser(null);
      showToast('Logged Out', 'You have been logged out', 'success');
      console.log('✅ Logged out successfully');
    } catch (error) {
      console.error('❌ Error logging out:', error);
      showToast('Error', 'Failed to logout', 'error');
    }
  };

  const renderPost = ({ item }: { item: any }) => <Post post={item} />;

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
        <Text style={styles.headerTitle}>Feed</Text>
        <View style={styles.headerButtons}>
          <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleLogout}
          >
            <Text style={styles.logoutButtonText}>🚪</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.createButton}
            onPress={() => navigation.navigate('CreatePost')}
          >
            <Text style={styles.createButtonText}>+</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Quick Access Menu */}
      <View style={styles.quickAccessContainer}>
        <TouchableOpacity
          style={styles.quickAccessButton}
          onPress={() => navigation.navigate('Notifications')}
        >
          <Text style={styles.quickAccessIcon}>🔔</Text>
          <Text style={styles.quickAccessLabel}>Alerts</Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={styles.quickAccessButton}
          onPress={handleOpenChessModal}
        >
          <Text style={styles.quickAccessIcon}>♟️</Text>
          <Text style={styles.quickAccessLabel}>Chess</Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={styles.quickAccessButton}
          onPress={() => navigation.navigate('Weather')}
        >
          <Text style={styles.quickAccessIcon}>🌤️</Text>
          <Text style={styles.quickAccessLabel}>Weather</Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={styles.quickAccessButton}
          onPress={() => navigation.navigate('Football')}
        >
          <Text style={styles.quickAccessIcon}>⚽</Text>
          <Text style={styles.quickAccessLabel}>Football</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={posts}
        renderItem={renderPost}
        keyExtractor={(item) => item._id}
        contentContainerStyle={styles.listContainer}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No posts yet</Text>
            <Text style={styles.emptySubtext}>Follow users to see their posts</Text>
          </View>
        }
      />

      {/* Chess Challenge Modal */}
      <Modal
        visible={showChessModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowChessModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>♟️ Challenge to Chess</Text>
              <TouchableOpacity onPress={() => setShowChessModal(false)}>
                <Text style={styles.modalCloseButton}>✕</Text>
              </TouchableOpacity>
            </View>
            
            <Text style={styles.modalSubtitle}>
              {loadingUsers
                ? 'Loading online users...'
                : availableUsers.length > 0
                ? 'Select a user to challenge:'
                : 'No online users available'}
            </Text>

            {loadingUsers ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="large" color={COLORS.primary} />
              </View>
            ) : availableUsers.length > 0 ? (
              <FlatList
                data={availableUsers}
                keyExtractor={(item) => item._id}
                style={styles.userList}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.userItem}
                    onPress={() => handleSendChallenge(item)}
                  >
                    <View style={styles.userInfo}>
                      <View style={styles.userAvatar}>
                        <Text style={styles.userAvatarText}>
                          {item.name?.charAt(0).toUpperCase() || '?'}
                        </Text>
                      </View>
                      <View>
                        <Text style={styles.userName}>{item.name}</Text>
                        <Text style={styles.userUsername}>@{item.username}</Text>
                      </View>
                    </View>
                    <View style={styles.onlineDot} />
                  </TouchableOpacity>
                )}
              />
            ) : (
              <View style={styles.modalEmpty}>
                <Text style={styles.emptyText}>
                  No online users to challenge.{'\n'}
                  Follow users to challenge them!
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Incoming Challenge Modal */}
      <Modal
        visible={!!incomingChallenge}
        transparent
        animationType="slide"
        onRequestClose={() => setIncomingChallenge(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.challengeModalContent}>
            <Text style={styles.challengeModalTitle}>♟️ Chess Challenge!</Text>
            <Text style={styles.challengeModalText}>
              {incomingChallenge?.fromName} challenged you to a chess match!
            </Text>
            <View style={styles.challengeModalButtons}>
              <TouchableOpacity
                style={[styles.challengeModalButton, styles.declineButton]}
                onPress={handleDeclineChallenge}
              >
                <Text style={styles.challengeModalButtonText}>Decline</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.challengeModalButton, styles.acceptButton]}
                onPress={handleAcceptChallenge}
              >
                <Text style={styles.challengeModalButtonText}>Accept</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoutButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.error,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutButtonText: {
    fontSize: 20,
  },
  createButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  createButtonText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: 'bold',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  listContainer: {
    paddingBottom: 20,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: COLORS.textGray,
  },
  quickAccessContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 15,
    paddingHorizontal: 10,
    backgroundColor: COLORS.backgroundLight,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  quickAccessButton: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    minWidth: 70,
  },
  quickAccessIcon: {
    fontSize: 28,
    marginBottom: 4,
  },
  quickAccessLabel: {
    fontSize: 11,
    color: COLORS.text,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: COLORS.backgroundLight,
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    maxHeight: '70%',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  modalCloseButton: {
    fontSize: 24,
    color: COLORS.textGray,
    padding: 4,
  },
  modalSubtitle: {
    fontSize: 14,
    color: COLORS.textGray,
    marginBottom: 16,
    textAlign: 'center',
  },
  modalLoading: {
    padding: 40,
    alignItems: 'center',
  },
  modalEmpty: {
    padding: 40,
    alignItems: 'center',
  },
  userList: {
    maxHeight: 300,
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 8,
    backgroundColor: COLORS.background,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  userAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  userAvatarText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  userName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 2,
  },
  userUsername: {
    fontSize: 14,
    color: COLORS.textGray,
  },
  onlineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.success,
  },
  challengeModalContent: {
    backgroundColor: COLORS.backgroundLight,
    borderRadius: 16,
    padding: 24,
    width: '90%',
    maxWidth: 350,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  challengeModalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 16,
    textAlign: 'center',
  },
  challengeModalText: {
    fontSize: 16,
    color: COLORS.text,
    marginBottom: 24,
    textAlign: 'center',
    lineHeight: 22,
  },
  challengeModalButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  challengeModalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  declineButton: {
    backgroundColor: COLORS.error,
  },
  acceptButton: {
    backgroundColor: COLORS.success,
  },
  challengeModalButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
});

export default FeedScreen;
