# OneSignal Setup for Incoming Calls

## ✅ What's Already Done:
1. OneSignal package installed (`react-native-onesignal` v5.2.16)
2. App ID configured in `AndroidManifest.xml`
3. OneSignal service created and configured
4. Backend already sends push notifications when user is offline

## 🔧 What You Need to Do:

### Step 1: Rebuild the Android App

The native OneSignal module needs to be linked by rebuilding:

```bash
cd D:\thredmobile\mobile
npx react-native run-android
```

**Important:** This will take a few minutes as it rebuilds the entire app with OneSignal native code.

### Step 2: Test Incoming Call Notification

1. **Close the app completely** on saif's phone (swipe away from recent apps)
2. From neyma's phone, call saif
3. Saif's phone should:
   - Show a notification
   - Ring (if phone is not on silent)
   - When tapped, open the app to answer the call

### Step 3: Verify Logs

After rebuild, you should see:
```
✅ OneSignal initialized
🔗 Linking OneSignal to user: [userId]
✅ User linked to OneSignal
```

Instead of:
```
⚠️ OneSignal is not available. Native module may not be linked properly.
```

## 📱 How It Works:

1. **User A calls User B (B is offline)**
   - Mobile app emits `callUser` event via socket
   - Backend sees B is offline
   - Backend sends OneSignal push notification to B's device

2. **User B's phone receives notification**
   - Shows system notification with caller name
   - Plays notification sound/vibration
   - User taps notification

3. **App opens and shows IncomingCallModal**
   - App connects to socket
   - Receives the `callUser` event
   - Shows IncomingCallModal
   - User can answer or decline

## 🔍 Troubleshooting:

### If notification doesn't appear:
1. Check phone notification settings are enabled for the app
2. Check OneSignal dashboard to see if notification was sent
3. Make sure the user is properly logged in and OneSignal has their ID

### If app doesn't wake up:
1. Check battery optimization settings - disable for your app
2. Check "Allow background activity" is enabled

### Common Issues:
- **Android 12+**: Needs "Appear on top" permission for incoming calls
- **Battery Saver**: May block notifications - whitelist the app
- **Do Not Disturb**: May silence notifications - test with DND off first

## Next Steps After Rebuild:

Once the app is rebuilt and OneSignal shows as initialized, the call flow will work like this:

**Both users online:** Normal WebRTC call (no notification needed)
**One user offline:** Push notification → User opens app → Sees IncomingCallModal → Can answer

That's it! 🎉
