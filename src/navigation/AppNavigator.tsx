import React, { useRef, useEffect } from 'react';
import { Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useUser } from '../context/UserContext';
import { COLORS } from '../utils/constants';
import IncomingCallModal from '../components/IncomingCallModal';
import oneSignalService from '../services/onesignal';

// Auth Screens
import LoginScreen from '../screens/Auth/LoginScreen';
import SignupScreen from '../screens/Auth/SignupScreen';

// Main Screens
import FeedScreen from '../screens/Home/FeedScreen';
import CreatePostScreen from '../screens/Post/CreatePostScreen';
import PostDetailScreen from '../screens/Post/PostDetailScreen';
import UserProfileScreen from '../screens/Profile/UserProfileScreen';
import SearchScreen from '../screens/Search/SearchScreen';
import NotificationsScreen from '../screens/Notifications/NotificationsScreen';
import WeatherScreen from '../screens/Weather/WeatherScreen';
import FootballScreen from '../screens/Football/FootballScreen';
import MessagesScreen from '../screens/Messages/MessagesScreen';
import ChatScreen from '../screens/Messages/ChatScreen';
import CallScreen from '../screens/Call/CallScreen';
import ChessScreen from '../screens/Chess/ChessScreen';
import ChessGameScreen from '../screens/Chess/ChessGameScreen';

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

// Auth Stack
const AuthStack = () => (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
      cardStyle: { backgroundColor: COLORS.background },
    }}
  >
    <Stack.Screen name="Login" component={LoginScreen} />
    <Stack.Screen name="Signup" component={SignupScreen} />
  </Stack.Navigator>
);

// Main Tab Navigator (after login)
const MainTabs = () => (
  <Tab.Navigator
    screenOptions={{
      headerShown: false,
      tabBarStyle: {
        backgroundColor: COLORS.backgroundLight,
        borderTopColor: COLORS.border,
        height: 60,
        paddingBottom: 8,
        paddingTop: 8,
      },
      tabBarActiveTintColor: COLORS.primary,
      tabBarInactiveTintColor: COLORS.textGray,
    }}
  >
    <Tab.Screen
      name="Feed"
      component={FeedScreen}
      options={{
        tabBarLabel: 'Home',
        tabBarIcon: ({ color }) => (
          <HomeIcon color={color} />
        ),
      }}
    />
    <Tab.Screen
      name="Search"
      component={SearchScreen}
      options={{
        tabBarLabel: 'Search',
        tabBarIcon: ({ color }) => (
          <SearchIcon color={color} />
        ),
      }}
    />
    <Tab.Screen
      name="Profile"
      component={UserProfileScreen}
      initialParams={{ username: 'self' }}
      options={{
        tabBarLabel: 'Profile',
        tabBarIcon: ({ color }) => (
          <ProfileIcon color={color} />
        ),
      }}
    />
    <Tab.Screen
      name="Messages"
      component={MessagesScreen}
      options={{
        tabBarLabel: 'Messages',
        tabBarIcon: ({ color }) => (
          <MessagesIcon color={color} />
        ),
      }}
    />
    {/* Hidden tabs - accessible via navigation but not shown in tab bar */}
    <Tab.Screen
      name="Notifications"
      component={NotificationsScreen}
      options={{
        tabBarButton: () => null, // Hide from tab bar
      }}
    />
    <Tab.Screen
      name="Chess"
      component={ChessScreen}
      options={{
        tabBarButton: () => null, // Hide from tab bar
      }}
    />
    <Tab.Screen
      name="Weather"
      component={WeatherScreen}
      options={{
        tabBarButton: () => null, // Hide from tab bar
      }}
    />
    <Tab.Screen
      name="Football"
      component={FootballScreen}
      options={{
        tabBarButton: () => null, // Hide from tab bar
      }}
    />
  </Tab.Navigator>
);

// Main Stack with Tabs and Modals
const MainStack = () => (
  <Stack.Navigator
    screenOptions={{
      headerShown: false,
      presentation: 'card',
    }}
  >
    <Stack.Screen name="MainTabs" component={MainTabs} />
    <Stack.Screen 
      name="CreatePost" 
      component={CreatePostScreen}
      options={{
        presentation: 'modal',
      }}
    />
    <Stack.Screen 
      name="PostDetail" 
      component={PostDetailScreen}
    />
    <Stack.Screen 
      name="UserProfile" 
      component={UserProfileScreen}
    />
    <Stack.Screen 
      name="ChatScreen" 
      component={ChatScreen}
    />
    <Stack.Screen 
      name="CallScreen" 
      component={CallScreen}
      options={{
        headerShown: false,
        presentation: 'fullScreenModal',
      }}
    />
    <Stack.Screen 
      name="ChessGame" 
      component={ChessGameScreen}
    />
  </Stack.Navigator>
);

// Simple Icon Components  
const HomeIcon = ({ color }: { color: string }) => (
  <Text style={{ fontSize: 24, color }}>🏠</Text>
);

const SearchIcon = ({ color }: { color: string }) => (
  <Text style={{ fontSize: 24, color }}>🔍</Text>
);

const ProfileIcon = ({ color }: { color: string }) => (
  <Text style={{ fontSize: 24, color }}>👤</Text>
);

const NotificationsIcon = ({ color }: { color: string }) => (
  <Text style={{ fontSize: 24, color }}>🔔</Text>
);

const MessagesIcon = ({ color }: { color: string }) => (
  <Text style={{ fontSize: 24, color }}>💬</Text>
);

const ChessIcon = ({ color }: { color: string }) => (
  <Text style={{ fontSize: 24, color }}>♟️</Text>
);

const WeatherIcon = ({ color }: { color: string }) => (
  <Text style={{ fontSize: 24, color }}>🌤️</Text>
);

const FootballIcon = ({ color }: { color: string }) => (
  <Text style={{ fontSize: 24, color }}>⚽</Text>
);

// Main App Navigator
const AppNavigator = () => {
  const { user, isLoading } = useUser();
  const navigationRef = useRef<any>(null);

  // Set navigation ref for OneSignal
  useEffect(() => {
    if (navigationRef.current) {
      oneSignalService.setNavigationRef(navigationRef.current);
      console.log('✅ Navigation ref set for OneSignal');
    }
  }, []);

  if (isLoading) {
    return null; // You can add a splash screen here
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <View style={{ flex: 1 }}>
        {user ? <MainStack /> : <AuthStack />}
        {user && <IncomingCallModal />}
      </View>
    </NavigationContainer>
  );
};

export default AppNavigator;
