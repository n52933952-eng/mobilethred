import React, { createContext, useContext, useState, useRef, useEffect } from 'react';
import {
  RTCPeerConnection,
  RTCSessionDescription,
  RTCIceCandidate,
  mediaDevices,
  MediaStream,
} from 'react-native-webrtc';
import { Platform, PermissionsAndroid } from 'react-native';
import { useSocket } from './SocketContext';
import { useUser } from './UserContext';

interface Call {
  isReceivingCall?: boolean;
  from?: string;
  userToCall?: string;
  name?: string;
  signal?: any;
  callType?: 'audio' | 'video';
}

interface WebRTCContextType {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  call: Call;
  callAccepted: boolean;
  callEnded: boolean;
  isCalling: boolean;
  callType: 'audio' | 'video';
  callUser: (userId: string, userName: string, type: 'audio' | 'video') => Promise<void>;
  answerCall: () => Promise<void>;
  leaveCall: () => void;
  toggleMute: () => void;
  toggleCamera: () => void;
  switchCamera: () => void;
  isMuted: boolean;
  isCameraOff: boolean;
  setIncomingCallFromNotification: (callerId: string, callerName: string, callType: 'audio' | 'video') => void;
}

const WebRTCContext = createContext<WebRTCContextType | undefined>(undefined);

// ICE servers configuration (STUN servers for NAT traversal)
const configuration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export const WebRTCProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { socket } = useSocket();
  const { user } = useUser();

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [call, setCall] = useState<Call>({});
  const [callAccepted, setCallAccepted] = useState(false);
  const [callEnded, setCallEnded] = useState(false);
  const [isCalling, setIsCalling] = useState(false);
  const [callType, setCallType] = useState<'audio' | 'video'>('video');
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);

  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const remoteUserIdRef = useRef<string | null>(null); // Track who we're calling/called by for ICE candidates
  const pendingIceCandidates = useRef<RTCIceCandidate[]>([]); // Queue ICE candidates that arrive before peer connection

  // Request permissions for camera and microphone (Android)
  const requestPermissions = async () => {
    if (Platform.OS === 'android') {
      try {
        const permissions = [
          PermissionsAndroid.PERMISSIONS.CAMERA,
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        ];
        
        const granted = await PermissionsAndroid.requestMultiple(permissions);
        
        const cameraGranted = granted['android.permission.CAMERA'] === PermissionsAndroid.RESULTS.GRANTED;
        const audioGranted = granted['android.permission.RECORD_AUDIO'] === PermissionsAndroid.RESULTS.GRANTED;
        
        if (!cameraGranted || !audioGranted) {
          console.error('❌ Permissions not granted');
          return false;
        }
        
        console.log('✅ Permissions granted');
        return true;
      } catch (error) {
        console.error('❌ Error requesting permissions:', error);
        return false;
      }
    }
    // iOS permissions are handled automatically via Info.plist
    return true;
  };

  // Initialize media stream
  const getMediaStream = async (type: 'audio' | 'video') => {
    try {
      // Request permissions first
      const hasPermissions = await requestPermissions();
      if (!hasPermissions) {
        throw new Error('Camera and microphone permissions are required');
      }

      const constraints = {
        audio: true,
        video: type === 'video' ? {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        } : false,
      };

      const stream = await mediaDevices.getUserMedia(constraints);
      setLocalStream(stream);
      return stream;
    } catch (error) {
      console.error('Error getting media stream:', error);
      throw error;
    }
  };

  // Create peer connection
  const createPeerConnection = (stream: MediaStream) => {
    const pc = new RTCPeerConnection(configuration);

    // Add local stream tracks to peer connection
    console.log('🎥 [CreatePeerConnection] Adding tracks to peer connection');
    console.log('🎥 [CreatePeerConnection] Stream tracks:', stream.getTracks().map(t => `${t.kind}(${t.enabled})`).join(', '));
    stream.getTracks().forEach(track => {
      pc.addTrack(track, stream);
      console.log(`✅ [CreatePeerConnection] Added ${track.kind} track:`, track.id);
    });

    // Handle remote stream
    pc.ontrack = (event) => {
      console.log('📹 [RemoteStream] Received remote track:', event.track.kind);
      console.log('📹 [RemoteStream] Track enabled:', event.track.enabled);
      console.log('📹 [RemoteStream] Streams count:', event.streams?.length || 0);
      if (event.streams && event.streams[0]) {
        const stream = event.streams[0];
        console.log('📹 [RemoteStream] Stream ID:', stream.id);
        console.log('📹 [RemoteStream] Stream tracks:', stream.getTracks().map(t => `${t.kind}(${t.id})`).join(', '));
        setRemoteStream(stream);
        console.log('✅ [RemoteStream] Remote stream set in state');
      } else {
        console.warn('⚠️ [RemoteStream] No streams in event');
      }
    };

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate && socket && remoteUserIdRef.current) {
        console.log('🧊 [ICE] Sending ICE candidate to:', remoteUserIdRef.current);
        console.log('🧊 [ICE] Candidate:', event.candidate.candidate?.substring(0, 50));
        socket.emit('iceCandidate', {
          userToCall: remoteUserIdRef.current,
          candidate: event.candidate,
          from: user?._id,
        });
      } else if (event.candidate === null) {
        // null candidate means all candidates have been sent
        console.log('🧊 [ICE] All ICE candidates sent (null candidate event)');
      } else if (event.candidate && !remoteUserIdRef.current) {
        console.warn('⚠️ [ICE] Cannot send ICE candidate - remoteUserIdRef not set');
      } else if (event.candidate && !socket) {
        console.warn('⚠️ [ICE] Cannot send ICE candidate - socket not available');
      }
    };

    // Handle connection state
    pc.onconnectionstatechange = () => {
      console.log('🔌 [ConnectionState] State changed to:', pc.connectionState);
      console.log('🔌 [ConnectionState] ICE connection state:', pc.iceConnectionState);
      console.log('🔌 [ConnectionState] ICE gathering state:', pc.iceGatheringState);
      
      if (pc.connectionState === 'connected') {
        console.log('✅ [ConnectionState] Connection established!');
      } else if (pc.connectionState === 'failed') {
        console.error('❌ [ConnectionState] Connection failed');
        leaveCall();
      }
      // Don't auto-disconnect on 'disconnected' state - might be temporary
    };

    peerConnection.current = pc;
    return pc;
  };

  // Cleanup peer connection
  const cleanupPeer = () => {
    if (peerConnection.current) {
      peerConnection.current.close();
      peerConnection.current = null;
    }
    
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(null);
    }
    
    if (remoteStream) {
      remoteStream.getTracks().forEach(track => track.stop());
      setRemoteStream(null);
    }
    
    remoteUserIdRef.current = null;
    pendingIceCandidates.current = [];
  };

  // Call user
  const callUser = async (userId: string, userName: string, type: 'audio' | 'video') => {
    try {
      console.log(`📞 [CallUser] Starting call to ${userName} (${type})...`);
      console.log(`📞 [CallUser] User ID: ${userId}, From: ${user?._id}`);
      
      // Store remote user ID for ICE candidates
      remoteUserIdRef.current = userId;
      
      setCallType(type);
      setIsCalling(true);
      setCallEnded(false);
      
      // Get media stream
      console.log('📹 [CallUser] Requesting media stream...');
      const stream = await getMediaStream(type);
      console.log('✅ [CallUser] Media stream obtained, tracks:', stream.getTracks().length);
      
      // Create peer connection
      console.log('🔌 [CallUser] Creating peer connection...');
      const pc = createPeerConnection(stream);
      console.log('✅ [CallUser] Peer connection created');
      
      // Create offer
      console.log('📝 [CallUser] Creating offer...');
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: type === 'video',
      });
      console.log('✅ [CallUser] Offer created:', offer.type);
      
      await pc.setLocalDescription(offer);
      console.log('✅ [CallUser] Local description set');
      
      // Send call signal via socket
      if (socket) {
        console.log('📡 [CallUser] Sending call signal via socket...');
        socket.emit('callUser', {
          userToCall: userId,
          signalData: offer,
          from: user?._id,
          name: user?.name || user?.username,
          callType: type,
        });
        console.log('✅ [CallUser] Call signal sent');
      } else {
        console.error('❌ [CallUser] Socket not available!');
      }
      
      setCall({ isReceivingCall: false, userToCall: userId });
      console.log('✅ [CallUser] Call initiated successfully');
    } catch (error) {
      console.error('❌ [CallUser] Error:', error);
      cleanupPeer();
      setIsCalling(false);
      remoteUserIdRef.current = null;
    }
  };

  // Answer call
  const answerCall = async () => {
    try {
      console.log('📞 [AnswerCall] Answering call...');
      console.log('📞 [AnswerCall] From:', call.from);
      
      // Store remote user ID for ICE candidates
      remoteUserIdRef.current = call.from || null;
      
      setCallAccepted(true);
      setIsCalling(false);
      setCallEnded(false);
      
      // Get media stream
      console.log('📹 [AnswerCall] Requesting media stream...');
      const stream = await getMediaStream(call.callType || 'video');
      console.log('✅ [AnswerCall] Media stream obtained, tracks:', stream.getTracks().length);
      
      // Create peer connection
      console.log('🔌 [AnswerCall] Creating peer connection...');
      const pc = createPeerConnection(stream);
      console.log('✅ [AnswerCall] Peer connection created');
      
      // Set remote description from incoming offer FIRST (required before adding ICE candidates)
      if (call.signal) {
        console.log('📝 [AnswerCall] Setting remote description from offer...');
        await pc.setRemoteDescription(new RTCSessionDescription(call.signal));
        console.log('✅ [AnswerCall] Remote description set');
        
        // NOW add any pending ICE candidates that arrived before we answered
        if (pendingIceCandidates.current.length > 0) {
          console.log(`🧊 [AnswerCall] Adding ${pendingIceCandidates.current.length} pending ICE candidates`);
          for (const candidate of pendingIceCandidates.current) {
            try {
              await pc.addIceCandidate(candidate);
              console.log('✅ [AnswerCall] Added pending ICE candidate');
            } catch (error) {
              console.error('❌ [AnswerCall] Error adding pending ICE candidate:', error);
            }
          }
          pendingIceCandidates.current = [];
        }
        
        // Create answer
        console.log('📝 [AnswerCall] Creating answer...');
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        console.log('✅ [AnswerCall] Answer created and local description set');
        
        // Send answer via socket
        if (socket && call.from) {
          console.log('📡 [AnswerCall] Sending answer via socket...');
          socket.emit('answerCall', {
            signal: answer,
            to: call.from,
          });
          console.log('✅ [AnswerCall] Answer sent');
        }
      } else {
        console.error('❌ [AnswerCall] No signal data in call');
      }
    } catch (error) {
      console.error('❌ [AnswerCall] Error:', error);
      cleanupPeer();
      setCallAccepted(false);
      remoteUserIdRef.current = null;
    }
  };

  // Leave call
  const leaveCall = () => {
    console.log('📴 [LeaveCall] Leaving call...');
    
    // Determine who to notify (the other user)
    const otherUserId = call.isReceivingCall ? call.from : call.userToCall;
    
    // Only notify backend if there's actually a call in progress
    if (socket && otherUserId && user?._id && (callAccepted || isCalling || call.isReceivingCall)) {
      console.log('📡 [LeaveCall] Emitting cancelCall:', { conversationId: otherUserId, sender: user._id });
      socket.emit('cancelCall', {
        conversationId: otherUserId,
        sender: user._id,
      });
    } else {
      console.log('⚠️ [LeaveCall] No active call to cancel');
    }
    
    // Clean up everything
    cleanupPeer();
    
    // Reset all states
    setCallEnded(true);
    setCallAccepted(false);
    setIsCalling(false);
    setCall({});
    
    setTimeout(() => {
      setCallEnded(false);
    }, 500);
  };

  // Toggle mute
  const toggleMute = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsMuted(!isMuted);
    }
  };

  // Toggle camera
  const toggleCamera = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsCameraOff(!isCameraOff);
    }
  };

  // Switch camera (front/back)
  const switchCamera = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => {
        // @ts-ignore - _switchCamera is a React Native WebRTC method
        track._switchCamera();
      });
    }
  };

  // Set incoming call state from notification (when user taps notification)
  const setIncomingCallFromNotification = (callerId: string, callerName: string, callType: 'audio' | 'video') => {
    console.log('📞 [NotificationCall] Setting incoming call from notification');
    console.log('📞 [NotificationCall] Caller:', callerName, '(', callerId, ')');
    console.log('📞 [NotificationCall] Call type:', callType);
    
    // Clear any pending ICE candidates
    pendingIceCandidates.current = [];
    
    // Set the call state (without signal - we'll request it from backend)
    setCall({
      isReceivingCall: true,
      from: callerId,
      userToCall: user?._id || '',
      name: callerName,
      signal: null, // Will be set when backend re-sends the call
      callType: callType,
    });
    setCallType(callType);
    
    // Wait for socket to be connected, then request call signal
    const requestSignal = () => {
      if (socket && socket.connected && user) {
        console.log('📡 [NotificationCall] Socket connected, requesting call signal from backend...');
        socket.emit('requestCallSignal', {
          callerId: callerId,
          receiverId: user._id,
        });
      } else {
        console.log('⏳ [NotificationCall] Waiting for socket connection...');
        // Retry after 500ms
        setTimeout(requestSignal, 500);
      }
    };
    
    // Start requesting
    requestSignal();
    
    console.log('✅ [NotificationCall] Incoming call state set');
  };

  // Socket event listeners
  useEffect(() => {
    if (!socket) {
      console.log('⚠️ [WebRTC] Socket not available');
      return;
    }

    console.log('🔌 [WebRTC] Setting up socket listeners');

    // Incoming call
    socket.on('callUser', (data: any) => {
      // Ignore if this is our own call being echoed back
      if (data.from === user?._id) {
        console.log('⚠️ [IncomingCall] Ignoring own call echo');
        return;
      }
      
      console.log('📞 [IncomingCall] Received incoming call');
      console.log('📞 [IncomingCall] From:', data.name, '(', data.from, ')');
      console.log('📞 [IncomingCall] Call type:', data.callType);
      console.log('📞 [IncomingCall] Signal:', data.signal?.type);
      
      // Clear any pending ICE candidates from previous calls
      pendingIceCandidates.current = [];
      
      setCall({
        isReceivingCall: true,
        from: data.from,
        userToCall: data.userToCall,
        name: data.name,
        signal: data.signal,
        callType: data.callType || 'video',
      });
      setCallType(data.callType || 'video');
      console.log('✅ [IncomingCall] Call state updated');
    });

    // Call answered (backend sends signal directly, not wrapped in object)
    socket.on('callAccepted', async (signal: any) => {
      console.log('✅ [CallAccepted] Call was accepted by remote peer');
      console.log('✅ [CallAccepted] Signal type:', signal?.type);
      setCallAccepted(true);
      setIsCalling(false);
      
      if (peerConnection.current && signal) {
        try {
          console.log('📝 [CallAccepted] Setting remote description from answer...');
          await peerConnection.current.setRemoteDescription(
            new RTCSessionDescription(signal)
          );
          console.log('✅ [CallAccepted] Remote description set successfully');
        } catch (error) {
          console.error('❌ [CallAccepted] Error setting remote description:', error);
        }
      } else {
        console.error('❌ [CallAccepted] Missing peer connection or signal', {
          hasPeerConnection: !!peerConnection.current,
          hasSignal: !!signal,
        });
      }
    });

    // ICE candidate received
    socket.on('iceCandidate', async (data: any) => {
      console.log('🧊 [ICE] Received ICE candidate from:', data.from);
      console.log('🧊 [ICE] Candidate data:', data.candidate?.candidate?.substring(0, 50));
      
      if (data.candidate) {
        const candidate = new RTCIceCandidate(data.candidate);
        
        if (peerConnection.current) {
          try {
            await peerConnection.current.addIceCandidate(candidate);
            console.log('✅ [ICE] ICE candidate added successfully');
          } catch (error) {
            console.error('❌ [ICE] Error adding ICE candidate:', error);
          }
        } else {
          // Peer connection not ready yet, queue the candidate
          console.log('📋 [ICE] Queueing ICE candidate (peer connection not ready)');
          pendingIceCandidates.current.push(candidate);
        }
      } else {
        console.warn('⚠️ [ICE] No candidate data in event');
      }
    });

    // Call ended
    socket.on('callEnded', () => {
      console.log('📴 [CallEnded] Call ended by other user');
      leaveCall();
    });

    // Call canceled (backend emits "CallCanceled" with capital C)
    socket.on('CallCanceled', () => {
      console.log('📴 [CallCanceled] Call was canceled by other user');
      
      // Clean up everything
      cleanupPeer();
      
      // Reset all call states
      setCallEnded(true);
      setCallAccepted(false);
      setIsCalling(false);
      setCall({});
      
      // Reset callEnded after a brief moment
      setTimeout(() => {
        setCallEnded(false);
      }, 500);
    });

    // User busy error
    socket.on('callBusyError', (data: any) => {
      console.log('📵 [CallBusy] User is busy:', data.message);
      cleanupPeer();
      setIsCalling(false);
      setCallEnded(true);
      alert('User is currently in a call. Please try again later.');
    });

    // Request to re-send call signal (when receiver comes online)
    socket.on('resendCallSignal', async (data: any) => {
      console.log('📞 [ResendCallSignal] Receiver came online, re-sending call signal...');
      // The caller should still have the call state, so we can re-initiate
      // But for now, we'll just log it - the receiver should handle it via requestCallSignal
    });

    console.log('✅ [WebRTC] Socket listeners set up');

    return () => {
      console.log('🔌 [WebRTC] Cleaning up socket listeners');
      socket.off('callUser');
      socket.off('callAccepted');
      socket.off('iceCandidate');
      socket.off('callEnded');
      socket.off('CallCanceled');
      socket.off('callBusyError');
    };
  }, [socket, user]);

  return (
    <WebRTCContext.Provider
      value={{
        localStream,
        remoteStream,
        call,
        callAccepted,
        callEnded,
        isCalling,
        callType,
        callUser,
        answerCall,
        leaveCall,
        toggleMute,
        toggleCamera,
        switchCamera,
        isMuted,
        isCameraOff,
        setIncomingCallFromNotification,
      }}
    >
      {children}
    </WebRTCContext.Provider>
  );
};

export const useWebRTC = () => {
  const context = useContext(WebRTCContext);
  if (!context) {
    throw new Error('useWebRTC must be used within WebRTCProvider');
  }
  return context;
};
