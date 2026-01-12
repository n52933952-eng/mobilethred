import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import { Chess } from 'chess.js';
import { useUser } from '../../context/UserContext';
import { useSocket } from '../../context/SocketContext';
import { COLORS } from '../../utils/constants';
import { useShowToast } from '../../hooks/useShowToast';
import ChessBoard from '../../components/ChessBoard';

const { width } = Dimensions.get('window');

interface ChessGameScreenProps {
  navigation: any;
  route: any;
}

const ChessGameScreen: React.FC<ChessGameScreenProps> = ({ navigation, route }) => {
  const { roomId, opponentId, color } = route.params;
  const { user } = useUser();
  const { socket } = useSocket();
  const showToast = useShowToast();

  console.log('♟️ [ChessGameScreen] Initializing with:', { roomId, opponentId, color });

  const chess = useMemo(() => new Chess(), []);
  const [fen, setFen] = useState(chess.fen());
  const [orientation, setOrientation] = useState<'white' | 'black'>(color || 'white');
  const [opponent, setOpponent] = useState<any>(null);
  const [gameLive, setGameLive] = useState(true); // Start game immediately
  const [gameOver, setGameOver] = useState(false);
  const [gameResult, setGameResult] = useState('');
  const [capturedWhite, setCapturedWhite] = useState<string[]>([]);
  const [capturedBlack, setCapturedBlack] = useState<string[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalMoves, setLegalMoves] = useState<string[]>([]);

  useEffect(() => {
    if (!socket || !roomId) {
      console.warn('⚠️ [ChessGameScreen] Socket or roomId not available');
      return;
    }

    console.log('♟️ [ChessGameScreen] Joining chess room:', roomId);
    console.log('♟️ [ChessGameScreen] My color:', color);
    console.log('♟️ [ChessGameScreen] Opponent ID:', opponentId);

    // Join chess room and request current game state
    socket.emit('joinChessRoom', { roomId, userId: user?._id });
    
    // Request the current game state (for games in progress)
    socket.emit('requestChessGameState', { roomId });

    // Listen for game state
    socket.on('gameState', handleGameState);
    socket.on('chessGameState', handleGameState); // Backend might send this instead
    socket.on('opponentMove', handleOpponentMove);
    socket.on('gameOver', handleGameOver);
    socket.on('opponentLeft', handleOpponentLeft);
    socket.on('opponentResigned', handleOpponentResigned);
    
    // Listen for moves sent to this room
    socket.on('chessMove', (data: any) => {
      console.log('♟️ [ChessGameScreen] Received chessMove event:', data);
      if (data.roomId === roomId) {
        handleOpponentMove(data);
      }
    });

    return () => {
      console.log('♟️ [ChessGameScreen] Leaving chess room');
      socket.off('gameState', handleGameState);
      socket.off('chessGameState', handleGameState);
      socket.off('opponentMove', handleOpponentMove);
      socket.off('gameOver', handleGameOver);
      socket.off('opponentLeft', handleOpponentLeft);
      socket.off('opponentResigned', handleOpponentResigned);
      socket.off('chessMove');
    };
  }, [socket, roomId]);

  useEffect(() => {
    fetchOpponent();
  }, [opponentId]);

  const fetchOpponent = async () => {
    if (!opponentId) {
      console.warn('⚠️ [ChessGameScreen] No opponentId provided');
      return;
    }

    console.log('👤 [ChessGameScreen] Fetching opponent:', opponentId);
    
    try {
      const baseUrl = 'https://media-1-aue5.onrender.com';
      const response = await fetch(`${baseUrl}/api/user/getUserPro/${opponentId}`, {
        credentials: 'include',
      });
      const data = await response.json();
      if (response.ok) {
        console.log('✅ [ChessGameScreen] Opponent fetched:', data.name);
        setOpponent(data);
      } else {
        console.error('❌ [ChessGameScreen] Failed to fetch opponent:', data);
      }
    } catch (error) {
      console.error('❌ [ChessGameScreen] Error fetching opponent:', error);
    }
  };

  const handleGameState = (data: any) => {
    console.log('📥 [ChessGameScreen] Game state received:', data);
    console.log('📥 [ChessGameScreen] FEN:', data.fen);
    console.log('📥 [ChessGameScreen] Captured White:', data.capturedWhite);
    console.log('📥 [ChessGameScreen] Captured Black:', data.capturedBlack);
    
    if (data.fen) {
      try {
        chess.load(data.fen);
        setFen(data.fen);
        console.log('✅ [ChessGameScreen] Game state FEN loaded:', data.fen);
      } catch (error) {
        console.error('❌ [ChessGameScreen] Failed to load game state FEN:', error);
      }
    }
    
    if (data.orientation) {
      setOrientation(data.orientation);
    }
    
    if (data.capturedWhite && Array.isArray(data.capturedWhite)) {
      console.log('📥 [ChessGameScreen] Setting captured white:', data.capturedWhite);
      setCapturedWhite(data.capturedWhite);
    }
    
    if (data.capturedBlack && Array.isArray(data.capturedBlack)) {
      console.log('📥 [ChessGameScreen] Setting captured black:', data.capturedBlack);
      setCapturedBlack(data.capturedBlack);
    }
    
    setGameLive(true);
  };

  const handleOpponentMove = (data: any) => {
    console.log('📥 ========== RECEIVED MOVE ==========');
    console.log('📥 Move data:', JSON.stringify(data, null, 2));
    console.log('📥 My current FEN:', chess.fen());
    console.log('📥 My color:', orientation);
    
    // IMPORTANT: Check if we already applied this move (our own move echoing back)
    // This happens when our own move echoes back through the socket - IGNORE IT!
    if (data.move && data.move.after) {
      const currentFen = chess.fen();
      // If our current state already matches the "after" state, we already applied this move
      if (currentFen === data.move.after) {
        console.log('✅ This is MY OWN move echoed back - IGNORING');
        console.log('📥 ====================================');
        return; // Skip - we already applied this move locally
      }
      console.log('✅ This is OPPONENT move - applying');
    }
    
    // Backend sends { move: { from, to, promotion, before, after, captured, color } }
    if (data.move) {
      // BEST APPROACH: If we have the 'after' FEN, just use it directly
      // This avoids any sync issues
      if (data.move.after) {
        console.log('✅ [ChessGameScreen] Using after FEN directly (most reliable)');
        try {
          chess.load(data.move.after);
          setFen(data.move.after);
          console.log('✅ [ChessGameScreen] FEN updated to:', data.move.after);
          
          // Update captured pieces if provided
          if (data.move.captured) {
            console.log(`🎯 [ChessGameScreen] Opponent captured: ${data.move.captured}, color: ${data.move.color}`);
            if (data.move.color === 'w') {
              setCapturedBlack(prev => {
                const updated = [...prev, data.move.captured];
                console.log('🎯 [ChessGameScreen] Updated capturedBlack:', updated);
                return updated;
              });
            } else {
              setCapturedWhite(prev => {
                const updated = [...prev, data.move.captured];
                console.log('🎯 [ChessGameScreen] Updated capturedWhite:', updated);
                return updated;
              });
            }
          }
        } catch (error) {
          console.error('❌ [ChessGameScreen] Failed to load after FEN:', error);
        }
      }
      // FALLBACK: Try to apply the move manually (only if no 'after' FEN)
      else {
        console.log('♟️ [ChessGameScreen] No after FEN, need to apply move manually:', data.move);
        
        // First, try to sync to the 'before' position if provided
        if (data.move.before) {
          const currentFen = chess.fen();
          if (currentFen !== data.move.before) {
            console.warn('⚠️ [ChessGameScreen] FEN mismatch! Syncing...');
            console.warn('⚠️ [ChessGameScreen] Current:', currentFen);
            console.warn('⚠️ [ChessGameScreen] Expected:', data.move.before);
            try {
              chess.load(data.move.before);
              setFen(data.move.before);
              console.log('✅ [ChessGameScreen] Synced to before position');
            } catch (error) {
              console.error('❌ [ChessGameScreen] Failed to sync to before position:', error);
              // Can't sync, skip this move to avoid errors
              return;
            }
          }
        }
        
        // Now try to apply the move
        try {
          // Only include promotion if it's actually a promotion move
          const moveObj: any = {
            from: data.move.from,
            to: data.move.to,
          };
          
          // Only add promotion parameter if explicitly provided
          if (data.move.promotion) {
            moveObj.promotion = data.move.promotion;
          }
          
          const moveResult = chess.move(moveObj);
          
          if (moveResult) {
            const newFen = chess.fen();
            setFen(newFen);
            console.log('✅ [ChessGameScreen] Move applied, new FEN:', newFen);
            
            // Track captured piece
            if (moveResult.captured) {
              console.log(`🎯 [ChessGameScreen] Captured: ${moveResult.captured}`);
              if (moveResult.color === 'w') {
                setCapturedBlack(prev => [...prev, moveResult.captured]);
              } else {
                setCapturedWhite(prev => [...prev, moveResult.captured]);
              }
            }
          } else {
            console.warn('⚠️ [ChessGameScreen] Move returned null, might be invalid');
          }
        } catch (error: any) {
          console.error('❌ [ChessGameScreen] Move application failed:', error.message);
          console.error('❌ [ChessGameScreen] This is OK - we\'re out of sync and will catch up on next gameState');
          // Don't crash - just skip this move, we'll get synced on the next gameState update
        }
      }
    }
    // Fallback: if FEN is provided directly (for compatibility)
    else if (data.fen) {
      try {
        chess.load(data.fen);
        setFen(data.fen);
        console.log('✅ [ChessGameScreen] FEN updated directly:', data.fen);
      } catch (error) {
        console.error('❌ [ChessGameScreen] Failed to load FEN:', error);
      }
      
      if (data.captured) {
        console.log('♟️ [ChessGameScreen] Piece captured:', data.captured);
        if (data.color === 'w') {
          setCapturedBlack(prev => [...prev, data.captured]);
        } else {
          setCapturedWhite(prev => [...prev, data.captured]);
        }
      }
    }
    
    setSelectedSquare(null);
    setLegalMoves([]);
    
    console.log('📥 Final FEN after applying move:', chess.fen());
    console.log('📥 ====================================');
    
    // Check if game is over
    if (chess.isGameOver()) {
      console.log('🏁 [ChessGameScreen] Game over detected');
      handleLocalGameOver();
    }
  };

  const handleGameOver = (data: any) => {
    console.log('🏁 Game over:', data);
    setGameOver(true);
    setGameResult(data.message || 'Game Over');
    showToast('Game Over', data.message, 'info');
  };

  const handleOpponentLeft = () => {
    Alert.alert(
      'Opponent Left',
      'Your opponent has left the game. You win by forfeit!',
      [
        {
          text: 'OK',
          onPress: () => navigation.goBack(),
        },
      ]
    );
  };

  const handleOpponentResigned = () => {
    console.log('🏳️ [ChessGameScreen] Opponent resigned!');
    Alert.alert(
      'Opponent Resigned',
      'Your opponent has resigned. You win!',
      [
        {
          text: 'OK',
          onPress: () => navigation.goBack(),
        },
      ]
    );
  };

  const handleLocalGameOver = () => {
    let message = '';
    
    if (chess.isCheckmate()) {
      const winner = chess.turn() === 'w' ? 'Black' : 'White';
      message = `Checkmate! ${winner} wins!`;
    } else if (chess.isDraw()) {
      message = 'Draw!';
    } else if (chess.isStalemate()) {
      message = 'Stalemate!';
    } else if (chess.isThreefoldRepetition()) {
      message = 'Draw by threefold repetition!';
    } else if (chess.isInsufficientMaterial()) {
      message = 'Draw by insufficient material!';
    }
    
    setGameOver(true);
    setGameResult(message);
    
    // Notify backend
    if (socket && roomId) {
      socket.emit('chessGameEnd', {
        roomId,
        reason: chess.isCheckmate() ? 'checkmate' : 'draw',
      });
    }
  };

  const handleSquarePress = useCallback((square: string) => {
    // Check if it's player's turn
    const currentTurn = chess.turn();
    const playerColor = orientation[0]; // 'w' or 'b'
    
    if (currentTurn !== playerColor || gameOver) {
      return;
    }

    if (!selectedSquare) {
      // Select a piece
      const piece = chess.get(square);
      if (piece && piece.color === playerColor) {
        setSelectedSquare(square);
        const moves = chess.moves({ square, verbose: true });
        setLegalMoves(moves.map(m => m.to));
      }
    } else {
      // Try to make a move
      if (square === selectedSquare) {
        // Deselect
        setSelectedSquare(null);
        setLegalMoves([]);
      } else {
        try {
          // Check if this is a promotion move (pawn reaching last rank)
          const piece = chess.get(selectedSquare);
          const isPawn = piece?.type === 'p';
          const toRank = square[1];
          const isPromotion = isPawn && (toRank === '8' || toRank === '1');
          
          const moveObj: any = {
            from: selectedSquare,
            to: square,
          };
          
          // Only add promotion if it's actually a promotion move
          if (isPromotion) {
            moveObj.promotion = 'q'; // Always promote to queen for simplicity
          }
          
          const move = chess.move(moveObj);
          
          if (move) {
            const beforeFen = move.before; // FEN before the move
            const newFen = chess.fen(); // FEN after the move
            setFen(newFen);
            setSelectedSquare(null);
            setLegalMoves([]);
            
            console.log('✅ [ChessGameScreen] MY MOVE:', {
              from: move.from,
              to: move.to,
              piece: move.piece,
              color: move.color,
              beforeFen,
              afterFen: newFen,
            });
            
            // Track captured pieces
            if (move.captured) {
              console.log(`🎯 [ChessGameScreen] I captured a ${move.captured} piece! My color: ${move.color}`);
              if (move.color === 'w') {
                setCapturedBlack(prev => {
                  const updated = [...prev, move.captured];
                  console.log('🎯 [ChessGameScreen] Updated capturedBlack:', updated);
                  return updated;
                });
              } else {
                setCapturedWhite(prev => {
                  const updated = [...prev, move.captured];
                  console.log('🎯 [ChessGameScreen] Updated capturedWhite:', updated);
                  return updated;
                });
              }
            }
            
            // Emit move to server with COMPLETE info
            if (socket && roomId && opponentId) {
              const moveData = {
                roomId,
                move: {
                  from: move.from,
                  to: move.to,
                  promotion: move.promotion,
                  before: beforeFen,  // FEN before move
                  after: newFen,      // FEN after move
                  captured: move.captured,
                  color: move.color,
                },
                to: opponentId, // CRITICAL: Backend needs this to forward the move!
                fen: newFen,
                capturedWhite: capturedWhite,
                capturedBlack: capturedBlack,
              };
              console.log('📤 [ChessGameScreen] Emitting MY move to server:', moveData);
              socket.emit('chessMove', moveData);
            } else {
              console.error('❌ [ChessGameScreen] Cannot emit move - missing:', {
                socket: !!socket,
                roomId: !!roomId,
                opponentId: !!opponentId
              });
            }
            
            // Check if game is over
            if (chess.isGameOver()) {
              handleLocalGameOver();
            }
          } else {
            // Invalid move, try selecting new piece
            const piece = chess.get(square);
            if (piece && piece.color === playerColor) {
              setSelectedSquare(square);
              const moves = chess.moves({ square, verbose: true });
              setLegalMoves(moves.map(m => m.to));
            } else {
              setSelectedSquare(null);
              setLegalMoves([]);
            }
          }
        } catch (error) {
          console.error('Move error:', error);
          setSelectedSquare(null);
          setLegalMoves([]);
        }
      }
    }
  }, [chess, orientation, gameOver, selectedSquare, socket, roomId]);

  const handleResign = () => {
    Alert.alert(
      'Resign',
      'Are you sure you want to resign?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Resign',
          style: 'destructive',
          onPress: () => {
            if (socket && roomId && opponentId) {
              console.log('🏳️ [ChessGameScreen] Resigning game...');
              console.log('🏳️ [ChessGameScreen] Room ID:', roomId);
              console.log('🏳️ [ChessGameScreen] Opponent ID:', opponentId);
              socket.emit('resignChess', { roomId, to: opponentId });
            } else {
              console.error('❌ [ChessGameScreen] Cannot resign - missing data');
            }
            navigation.goBack();
          },
        },
      ]
    );
  };

  const renderCapturedPieces = (pieces: string[], color: 'white' | 'black') => {
    const pieceSymbols: { [key: string]: string } = {
      p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚',
    };
    
    console.log(`🎯 [ChessGameScreen] Rendering captured ${color} pieces:`, pieces);
    
    if (pieces.length === 0) {
      return null; // Don't render if no pieces captured
    }
    
    return (
      <View style={styles.capturedContainer}>
        <Text style={styles.capturedTitle}>
          Captured {color === 'white' ? 'White' : 'Black'} Pieces ({pieces.length})
        </Text>
        <View style={styles.capturedPieces}>
          {pieces.map((piece, index) => (
            <Text key={index} style={styles.capturedPiece}>
              {pieceSymbols[piece.toLowerCase()] || piece}
            </Text>
          ))}
        </View>
      </View>
    );
  };

  if (!gameLive) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Waiting for game to start...</Text>
      </View>
    );
  }

  const isPlayerTurn = chess.turn() === orientation[0];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chess Game</Text>
        <TouchableOpacity onPress={handleResign} style={styles.resignButton}>
          <Text style={styles.resignText}>Resign</Text>
        </TouchableOpacity>
      </View>

      {/* Opponent Info */}
      <View style={styles.playerInfo}>
        <Text style={styles.playerName}>
          {opponent?.name || 'Opponent'} ({orientation === 'white' ? 'Black' : 'White'})
        </Text>
        <View style={styles.turnIndicatorContainer}>
          {!isPlayerTurn && !gameOver && (
            <Text style={styles.turnIndicator}>Thinking...</Text>
          )}
        </View>
      </View>

      {/* Captured pieces (opponent's) */}
      {renderCapturedPieces(
        orientation === 'white' ? capturedBlack : capturedWhite,
        orientation === 'white' ? 'black' : 'white'
      )}

      {/* Chess Board */}
      <View style={styles.boardWrapper}>
        <View style={styles.boardContainer}>
          <ChessBoard
            fen={fen}
            orientation={orientation}
            onSquarePress={handleSquarePress}
            selectedSquare={selectedSquare}
            legalMoves={legalMoves}
          />
        </View>
      </View>

      {/* Captured pieces (player's) */}
      {renderCapturedPieces(
        orientation === 'white' ? capturedWhite : capturedBlack,
        orientation === 'white' ? 'white' : 'black'
      )}

      {/* Player Info */}
      <View style={styles.playerInfo}>
        <Text style={styles.playerName}>
          {user?.name} ({orientation === 'white' ? 'White' : 'Black'})
        </Text>
        <View style={styles.turnIndicatorContainer}>
          {isPlayerTurn && !gameOver && (
            <Text style={[styles.turnIndicator, styles.yourTurn]}>Your Turn</Text>
          )}
        </View>
      </View>

      {/* Game Over Overlay */}
      {gameOver && (
        <View style={styles.gameOverOverlay}>
          <View style={styles.gameOverBox}>
            <Text style={styles.gameOverTitle}>Game Over</Text>
            <Text style={styles.gameOverMessage}>{gameResult}</Text>
            <TouchableOpacity
              style={styles.gameOverButton}
              onPress={() => navigation.goBack()}
            >
              <Text style={styles.gameOverButtonText}>Back to Lobby</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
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
  loadingText: {
    color: COLORS.text,
    fontSize: 16,
    marginTop: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: {
    padding: 5,
  },
  backArrow: {
    fontSize: 24,
    color: COLORS.text,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  resignButton: {
    padding: 5,
  },
  resignText: {
    color: COLORS.error,
    fontSize: 14,
    fontWeight: 'bold',
  },
  playerInfo: {
    padding: 15,
    alignItems: 'center',
  },
  playerName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  turnIndicatorContainer: {
    minHeight: 22, // Fixed height to prevent layout shifts
    marginTop: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  turnIndicator: {
    fontSize: 14,
    color: COLORS.textGray,
  },
  yourTurn: {
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  capturedContainer: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    minHeight: 50, // Fixed height to prevent layout shifts when pieces are captured
  },
  capturedTitle: {
    fontSize: 12,
    color: COLORS.textGray,
    marginBottom: 4,
  },
  capturedPieces: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  capturedPiece: {
    fontSize: 20,
    marginRight: 4,
  },
  boardWrapper: {
    width: '100%',
    aspectRatio: 1,
    maxWidth: width,
    alignSelf: 'center',
  },
  boardContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  gameOverOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gameOverBox: {
    backgroundColor: COLORS.backgroundLight,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    minWidth: 280,
  },
  gameOverTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 12,
  },
  gameOverMessage: {
    fontSize: 16,
    color: COLORS.textGray,
    textAlign: 'center',
    marginBottom: 24,
  },
  gameOverButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  gameOverButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default ChessGameScreen;
