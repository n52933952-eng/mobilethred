import React, { useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
  Image,
} from 'react-native';
import { useWebRTC } from '../context/WebRTCContext';
import { useNavigation } from '@react-navigation/native';
import { COLORS } from '../utils/constants';

const { width } = Dimensions.get('window');

const IncomingCallModal: React.FC = () => {
  const { call, answerCall, leaveCall, callAccepted } = useWebRTC();
  const navigation = useNavigation<any>();
  const pulseAnim = React.useRef(new Animated.Value(1)).current;

  const isVisible = call.isReceivingCall && !callAccepted;

  useEffect(() => {
    if (isVisible) {
      // Start pulsing animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.1,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isVisible]);

  const handleAnswer = async () => {
    await answerCall();
    navigation.navigate('CallScreen', { userName: call.name });
  };

  const handleDecline = () => {
    leaveCall();
  };

  if (!isVisible) {
    return null;
  }

  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="fade"
      statusBarTranslucent
    >
      <View style={styles.container}>
        <View style={styles.modalContent}>
          {/* Caller Info */}
          <View style={styles.callerInfo}>
            <Animated.View
              style={[
                styles.avatarContainer,
                { transform: [{ scale: pulseAnim }] },
              ]}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {call.name?.[0]?.toUpperCase() || '?'}
                </Text>
              </View>
            </Animated.View>

            <Text style={styles.callerName}>{call.name || 'Unknown'}</Text>
            <Text style={styles.callType}>
              {call.callType === 'video' ? '📹 Video Call' : '📞 Voice Call'}
            </Text>
            <Text style={styles.incomingText}>Incoming call...</Text>
          </View>

          {/* Action Buttons */}
          <View style={styles.actions}>
            {/* Decline Button */}
            <TouchableOpacity
              style={[styles.actionButton, styles.declineButton]}
              onPress={handleDecline}
            >
              <View style={styles.buttonInner}>
                <Text style={styles.actionIcon}>📞</Text>
              </View>
              <Text style={styles.actionLabel}>Decline</Text>
            </TouchableOpacity>

            {/* Answer Button */}
            <TouchableOpacity
              style={[styles.actionButton, styles.answerButton]}
              onPress={handleAnswer}
            >
              <View style={styles.buttonInner}>
                <Text style={styles.actionIcon}>📞</Text>
              </View>
              <Text style={styles.actionLabel}>Answer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: width - 40,
    backgroundColor: COLORS.backgroundLight,
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
  },
  callerInfo: {
    alignItems: 'center',
    marginBottom: 40,
  },
  avatarContainer: {
    marginBottom: 20,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  avatarText: {
    fontSize: 40,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  callerName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 8,
  },
  callType: {
    fontSize: 18,
    color: COLORS.primary,
    marginBottom: 4,
  },
  incomingText: {
    fontSize: 16,
    color: COLORS.textGray,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
  },
  actionButton: {
    alignItems: 'center',
  },
  buttonInner: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  declineButton: {},
  answerButton: {},
  actionIcon: {
    fontSize: 32,
  },
  actionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
});

export default IncomingCallModal;
