import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { UserProvider } from './context/UserContext';
import { PostProvider } from './context/PostContext';
import { SocketProvider } from './context/SocketContext';
import { WebRTCProvider } from './context/WebRTCContext';
import AppNavigator from './navigation/AppNavigator';
import oneSignalService from './services/onesignal';

const App = () => {
  useEffect(() => {
    // Initialize OneSignal push notifications
    oneSignalService.initialize();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" backgroundColor="#000000" />
        <UserProvider>
          <PostProvider>
            <SocketProvider>
              <WebRTCProvider>
                <AppNavigator />
              </WebRTCProvider>
            </SocketProvider>
          </PostProvider>
        </UserProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

export default App;
