# OneSignal Debug Guide

## Check if OneSignal is Working:

### 1. Check Mobile App Logs

After opening the app, look for these logs:

**✅ Good (Working):**
```
✅ OneSignal initialized
🔗 Linking OneSignal to user: [userId]
✅ User linked to OneSignal
✅ OneSignal Player ID: [some-uuid]
```

**❌ Bad (Not Working):**
```
⚠️ OneSignal is not available. Native module may not be linked properly.
⚠️ OneSignal Player ID not available
```

### 2. Check Backend Logs

When neyma calls saif (saif offline), check backend console for:

**✅ Should see:**
```
📱 User [saifId] is offline, sending push notification
✅ Push notification sent for incoming call
```

**❌ If not sending:**
```
📱 User [saifId] is offline, sending push notification
❌ Error sending call push notification: [error]
```

### 3. Check OneSignal Dashboard

1. Go to: https://app.onesignal.com/
2. Login with your account
3. Select your app
4. Go to "Delivery" → "Recent Messages"
5. Look for the call notification

Should show:
- **Recipients:** 1
- **Delivered:** 1
- **Clicked:** 0 (until user taps)

### 4. Test Push Notification Manually

To verify OneSignal is working, send a test notification:

1. Go to OneSignal Dashboard
2. Click "Messages" → "New Push"
3. Select "Send to Particular Users"
4. Enter saif's user ID: `695c805e44a37cd0b730ffeb`
5. Write a test message
6. Click Send

If saif's phone gets this test notification, OneSignal is working!

## Common Issues:

### Issue 1: Module Not Linked

**Symptoms:** App shows "OneSignal is not available"

**Solution:**
```bash
cd D:\thredmobile\mobile

# Clean build
cd android
./gradlew clean
cd ..

# Rebuild
npx react-native run-android
```

### Issue 2: Wrong External User ID

**Symptoms:** Backend sends notification, but phone doesn't receive

**Check:** Backend logs should show the EXACT user ID as shown in mobile logs

**Fix:** Make sure user ID matches exactly:
- Mobile: `oneSignalService.setUserId(user._id)`
- Backend: `sendCallNotification(userToCall, ...)`
- Both should use MongoDB _id (e.g., `695c805e44a37cd0b730ffeb`)

### Issue 3: OneSignal REST API Key Wrong

**Check:** In `backend/services/pushNotifications.js`:
```javascript
const ONESIGNAL_REST_API_KEY = 'r16pjffbruyi4gudkmogbo3c';
```

**Verify:** Go to OneSignal Dashboard → Settings → Keys & IDs → REST API Key

### Issue 4: User Not Detected as Offline

**Symptoms:** Backend doesn't send notification at all

**Check:** Backend logs should show:
```
📱 User [userId] is offline, sending push notification
```

If it shows user as online, the issue is socket connection not closing properly.

### Issue 5: Android Notification Permissions

**Check:**
1. Settings → Apps → Your App → Notifications
2. Make sure notifications are ENABLED

### Issue 6: Battery Optimization

Some Android phones block background notifications.

**Fix:**
1. Settings → Battery → Battery Optimization
2. Find your app
3. Select "Don't optimize"

### Issue 7: Notification Arrives But No Sound

**Check:**
1. Phone not on silent mode
2. Notification channel has sound enabled
3. Do Not Disturb is OFF

## Quick Test Commands:

### Check if OneSignal native module exists:
```bash
cd D:\thredmobile\mobile\android\app\src\main
find . -name "*OneSignal*"
```

### Check if OneSignal is in build.gradle dependencies:
```bash
cd D:\thredmobile\mobile\android\app
cat build.gradle | grep -i onesignal
```

## Next Steps:

1. Open the app
2. Check logs (look for ✅ or ⚠️ from OneSignal)
3. Share the exact logs here
4. We'll fix based on what we see
