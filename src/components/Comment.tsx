import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS } from '../utils/constants';

interface CommentProps {
  comment: any;
  postId: string;
}

const Comment: React.FC<CommentProps> = ({ comment, postId }) => {
  return (
    <View style={styles.container}>
      <Text style={styles.username}>@{comment.username || 'Anonymous'}</Text>
      <Text style={styles.text}>{comment.text}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  username: {
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 4,
  },
  text: {
    color: COLORS.text,
  },
});

export default Comment;
