import {OneSignal} from 'react-native-onesignal';
import {Platform, PermissionsAndroid} from 'react-native';

// OneSignal App ID
const ONESIGNAL_APP_ID = '63af553f-4dfb-449d-9f22-38d6e006094b';

class OneSignalService {
  private navigationRef: any = null;
  private isInitialized = false;

  setNavigationRef(ref: any) {
    this.navigationRef = ref;
  }

  async initialize() {
    console.log('🔔 Initializing OneSignal...');
    
    // Check if OneSignal methods are available
    if (!OneSignal || !OneSignal.initialize) {
      console.warn('⚠️ OneSignal is not available. Native module may not be linked properly.');
      console.warn('⚠️ OneSignal object:', OneSignal);
      return;
    }
    
    try {
      // OneSignal v5: Initialize from JavaScript
      console.log('🔔 Calling OneSignal.initialize()...');
      OneSignal.initialize(ONESIGNAL_APP_ID);
      
      // Enable verbose logging for debugging
      OneSignal.Debug.setLogLevel(6); // 6 = Verbose
      console.log('✅ OneSignal.initialize() completed');
      this.isInitialized = true;

      // Request notification permission (Android 13+ requires runtime permission)
      if (Platform.OS === 'android' && Platform.Version >= 33) {
        console.log('🔔 Android 13+: Requesting POST_NOTIFICATIONS permission...');
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        );
        console.log('🔔 POST_NOTIFICATIONS permission result:', granted);
      }

      // Request notification permission
      console.log('🔔 Requesting OneSignal notification permission...');
      const permissionGranted = await OneSignal.Notifications.requestPermission(true);
      console.log('✅ OneSignal permission granted:', permissionGranted);

      // Notification received while app is in foreground
      OneSignal.Notifications.addEventListener('foregroundWillDisplay', (event) => {
        console.log('📩 Notification received in foreground:', event);
        const notification = event.getNotification();
        const data = notification.additionalData;
        
        // For call notifications, always display even in foreground
        if (data?.type === 'call') {
          console.log('📞 Call notification in foreground - displaying with sound');
          notification.display();
        } else {
          notification.display();
        }
      });

      // Notification clicked/opened
      OneSignal.Notifications.addEventListener('click', (event) => {
        console.log('👆 Notification clicked:', JSON.stringify(event, null, 2));
        const notification = event.notification;
        
        // Check if user clicked an action button
        const actionId = event.result?.actionId;
        console.log('👆 Action ID:', actionId);
        console.log('👆 Event result:', JSON.stringify(event.result, null, 2));
        console.log('👆 Notification data:', JSON.stringify(notification.additionalData, null, 2));
        
        // Handle navigation based on notification data
        const data = notification.additionalData;
        if (data) {
          this.handleNotificationAction(data, actionId);
        } else {
          console.warn('⚠️ No additional data in notification');
        }
      });

      console.log('✅ OneSignal initialized');
    } catch (error) {
      console.error('❌ Error initializing OneSignal:', error);
    }
  }

  // Link user ID to OneSignal
  async setUserId(userId: string) {
    if (!this.isInitialized) {
      console.warn('⚠️ OneSignal not initialized yet, waiting...');
      // Wait a bit and try again
      setTimeout(() => this.setUserId(userId), 1000);
      return;
    }
    
    if (!OneSignal || !OneSignal.login) {
      console.warn('⚠️ OneSignal not available, cannot link user');
      return;
    }
    
    try {
      console.log('🔗 Linking OneSignal to user:', userId);
      OneSignal.login(userId);
      console.log('✅ User linked to OneSignal');
      
      // Get and log the subscription ID
      setTimeout(async () => {
        try {
          const pushSubscription = OneSignal.User.pushSubscription;
          const subscriptionId = pushSubscription.getPushSubscriptionId();
          const optedIn = pushSubscription.getOptedIn();
          console.log('📱 OneSignal Subscription ID:', subscriptionId);
          console.log('📱 OneSignal Opted In:', optedIn);
          console.log('📱 OneSignal External User ID:', userId);
        } catch (e) {
          console.error('❌ Error getting subscription info:', e);
        }
      }, 2000);
    } catch (error) {
      console.error('❌ Error linking user to OneSignal:', error);
    }
  }

  // Unlink user when logging out
  async removeUserId() {
    if (!OneSignal || !OneSignal.logout) {
      return;
    }
    try {
      console.log('🔓 Unlinking user from OneSignal');
      OneSignal.logout();
      console.log('✅ User unlinked from OneSignal');
    } catch (error) {
      console.error('❌ Error unlinking user from OneSignal:', error);
    }
  }

  // Get OneSignal player ID
  async getPlayerId(): Promise<string | null> {
    if (!OneSignal || !OneSignal.User) {
      return null;
    }
    try {
      const pushSubscription = OneSignal.User.pushSubscription;
      return pushSubscription.getPushSubscriptionId() || null;
    } catch (error) {
      console.error('Error getting OneSignal player ID:', error);
      return null;
    }
  }

  // Open call screen from notification
  openCallScreen(data: any, shouldAutoAnswer: boolean = false, isDecline: boolean = false) {
    if (isDecline) {
      console.log('📴 Declining call from notification');
      // TODO: Emit cancelCall to backend via socket
      // For now, just navigate away
      return;
    }

    const navigateToCall = () => {
      if (this.navigationRef) {
        console.log('✅ Navigating to CallScreen from notification');
        this.navigationRef.navigate('CallScreen', {
          userName: data.callerName,
          userId: data.callerId,
          callType: data.callType,
          isFromNotification: true,
          shouldAutoAnswer: shouldAutoAnswer
        });
      } else {
        console.warn('⚠️ Navigation ref not set, retrying...');
        setTimeout(navigateToCall, 500);
      }
    };

    // Wait a bit for app to initialize if coming from background
    setTimeout(navigateToCall, 300);
  }

  // Handle notification actions (navigation, etc.)
  handleNotificationAction(data: any, actionId?: string) {
    console.log('📩 Handling notification action:', data);
    console.log('📩 Action ID:', actionId);
    
    // Handle different notification types
    if (data.type === 'call') {
      // Incoming call notification
      console.log('📞 Call notification action:', {
        callerId: data.callerId,
        callerName: data.callerName,
        callType: data.callType,
        action: actionId
      });
      
      // Handle action button clicks
      if (actionId === 'answer_call') {
        console.log('✅ User clicked Answer button - opening call screen');
        // Open app directly to call screen and auto-answer
        this.openCallScreen(data, true);
      } else if (actionId === 'decline_call') {
        console.log('❌ User clicked Decline button');
        // Decline the call - we'll handle this in the app
        this.openCallScreen(data, false, true); // isDecline = true
      } else {
        // User tapped the notification body (not a button)
        console.log('📱 User tapped notification body - opening call screen');
        // Open to call screen but don't auto-answer (show incoming call UI)
        this.openCallScreen(data, false);
      }
    } else if (data.type === 'message') {
      // New message notification
      console.log('💬 New message notification');
      if (this.navigationRef && data.conversationId) {
        this.navigationRef.navigate('ChatScreen', {
          conversationId: data.conversationId
        });
      }
    } else if (data.type === 'like' || data.type === 'comment') {
      // Post notifications
      console.log('📱 Post notification');
      if (this.navigationRef && data.postId) {
        this.navigationRef.navigate('PostDetail', {
          postId: data.postId
        });
      }
    } else if (data.type === 'chess_challenge' || data.type === 'chess_move') {
      // Chess notification
      console.log('♟️ Chess notification');
      if (this.navigationRef && data.gameId) {
        this.navigationRef.navigate('ChessGameScreen', {
          gameId: data.gameId
        });
      }
    }
  }

  // Subscribe to tags (for targeted notifications)
  async sendTag(key: string, value: string) {
    if (!OneSignal || !OneSignal.User) {
      return;
    }
    try {
      OneSignal.User.addTag(key, value);
      console.log(`✅ Tag sent: ${key} = ${value}`);
    } catch (error) {
      console.error('Error sending tag:', error);
    }
  }

  // Delete tag
  async deleteTag(key: string) {
    if (!OneSignal || !OneSignal.User) {
      return;
    }
    try {
      OneSignal.User.removeTag(key);
      console.log(`✅ Tag deleted: ${key}`);
    } catch (error) {
      console.error('Error deleting tag:', error);
    }
  }
}

export default new OneSignalService();
