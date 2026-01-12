import React, { useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  StatusBar,
} from 'react-native';
import { RTCView } from 'react-native-webrtc';
import { useWebRTC } from '../../context/WebRTCContext';
import { COLORS } from '../../utils/constants';

const { width, height } = Dimensions.get('window');

interface CallScreenProps {
  navigation: any;
  route: any;
}

const CallScreen: React.FC<CallScreenProps> = ({ navigation, route }) => {
  const {
    localStream,
    remoteStream,
    callAccepted,
    callEnded,
    callType,
    call,
    answerCall,
    leaveCall,
    toggleMute,
    toggleCamera,
    switchCamera,
    isMuted,
    isCameraOff,
    setIncomingCallFromNotification,
  } = useWebRTC();

  const { userName, userId, callType: routeCallType, isFromNotification, shouldAutoAnswer } = route.params || {};

  // Handle notification-triggered calls
  useEffect(() => {
    if (isFromNotification && userId && userName && routeCallType) {
      console.log('📞 [CallScreen] Opened from notification, setting incoming call...');
      console.log('📞 [CallScreen] Caller:', userName, '(', userId, ')');
      console.log('📞 [CallScreen] Should auto-answer:', shouldAutoAnswer);
      
      // If call state is not set, trigger it from notification data
      if (!call.isReceivingCall && !callAccepted) {
        setIncomingCallFromNotification(userId, userName, routeCallType);
      }
    }
  }, [isFromNotification, userId, userName, routeCallType]);

  // Auto-answer if user clicked Answer button from notification
  useEffect(() => {
    if (shouldAutoAnswer) {
      console.log('✅ [CallScreen] Should auto-answer from notification');
      
      // If call state is already set, answer immediately
      if (call.isReceivingCall && call.signal && !callAccepted) {
        console.log('✅ [CallScreen] Call state ready, answering now...');
        answerCall();
      } else if (call.isReceivingCall && !call.signal) {
        // Call state set but no signal yet - wait for signal
        console.log('⏳ [CallScreen] Waiting for call signal...');
        const checkSignal = setInterval(() => {
          if (call.signal && !callAccepted) {
            console.log('✅ [CallScreen] Signal received, answering now...');
            answerCall();
            clearInterval(checkSignal);
          }
        }, 200);
        
        // Timeout after 5 seconds
        setTimeout(() => {
          clearInterval(checkSignal);
        }, 5000);
      } else if (!call.isReceivingCall) {
        // Call state not set yet - trigger it
        console.log('📞 [CallScreen] Setting up incoming call from notification...');
        if (userId && userName && routeCallType) {
          setIncomingCallFromNotification(userId, userName, routeCallType);
        }
      }
    }
  }, [shouldAutoAnswer, call.isReceivingCall, call.signal, callAccepted, userId, userName, routeCallType]);

  useEffect(() => {
    if (callEnded) {
      navigation.goBack();
    }
  }, [callEnded, navigation]);

  const handleLeaveCall = () => {
    leaveCall();
    navigation.goBack();
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />

      {/* Remote Video (Full Screen) */}
      {callAccepted && remoteStream && callType === 'video' ? (
        <RTCView
          streamURL={remoteStream.toURL()}
          style={styles.remoteVideo}
          objectFit="cover"
          zOrder={0}
        />
      ) : (
        <View style={styles.placeholderContainer}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarTextLarge}>
              {userName?.[0]?.toUpperCase() || '?'}
            </Text>
          </View>
          <Text style={styles.userName}>{userName || 'User'}</Text>
          <Text style={styles.statusText}>
            {callAccepted ? 'Connected' : 'Connecting...'}
          </Text>
        </View>
      )}

      {/* Local Video (Picture in Picture) */}
      {localStream && callType === 'video' && !isCameraOff && (
        <View style={styles.localVideoContainer}>
          <RTCView
            streamURL={localStream.toURL()}
            style={styles.localVideo}
            objectFit="cover"
            zOrder={1}
            mirror={true}
          />
        </View>
      )}

      {/* Call Controls */}
      <View style={styles.controlsContainer}>
        <View style={styles.controls}>
          {/* Mute Button */}
          <TouchableOpacity
            style={[styles.controlButton, isMuted && styles.controlButtonActive]}
            onPress={toggleMute}
          >
            <Text style={styles.controlIcon}>{isMuted ? '🔇' : '🎤'}</Text>
          </TouchableOpacity>

          {/* Video Toggle (Only for video calls) */}
          {callType === 'video' && (
            <>
              <TouchableOpacity
                style={[styles.controlButton, isCameraOff && styles.controlButtonActive]}
                onPress={toggleCamera}
              >
                <Text style={styles.controlIcon}>{isCameraOff ? '📷' : '📹'}</Text>
              </TouchableOpacity>

              {/* Switch Camera */}
              <TouchableOpacity
                style={styles.controlButton}
                onPress={switchCamera}
              >
                <Text style={styles.controlIcon}>🔄</Text>
              </TouchableOpacity>
            </>
          )}

          {/* End Call Button */}
          <TouchableOpacity
            style={[styles.controlButton, styles.endCallButton]}
            onPress={handleLeaveCall}
          >
            <Text style={styles.controlIcon}>📞</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Call Info Overlay */}
      <View style={styles.topOverlay}>
        <Text style={styles.callTypeText}>
          {callType === 'video' ? '📹 Video Call' : '📞 Voice Call'}
        </Text>
        <Text style={styles.durationText}>
          {callAccepted ? 'Connected' : 'Calling...'}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  remoteVideo: {
    width: width,
    height: height,
  },
  placeholderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  avatarLarge: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  avatarTextLarge: {
    fontSize: 48,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  userName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 8,
  },
  statusText: {
    fontSize: 16,
    color: COLORS.textGray,
  },
  localVideoContainer: {
    position: 'absolute',
    top: 60,
    right: 20,
    width: 120,
    height: 160,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  localVideo: {
    width: '100%',
    height: '100%',
  },
  controlsContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: 40,
    paddingHorizontal: 20,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  controlButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    backdropFilter: 'blur(10px)',
  },
  controlButtonActive: {
    backgroundColor: COLORS.error,
  },
  endCallButton: {
    backgroundColor: COLORS.error,
    width: 70,
    height: 70,
    borderRadius: 35,
  },
  controlIcon: {
    fontSize: 28,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
  },
  callTypeText: {
    fontSize: 18,
    color: '#FFFFFF',
    fontWeight: 'bold',
    marginBottom: 4,
  },
  durationText: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
  },
});

export default CallScreen;
