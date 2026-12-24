const { withMainActivity } = require('expo/config-plugins');

/**
 * Android photographs the app for its list of recent apps before the lock can
 * cover it, and there are names of minors on screen. From Android 13 the list
 * can go without the picture and screenshots still work.
 */
const AFTER = /super\.onCreate\((null|savedInstanceState)\)\n/;
const LINE = '    if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false)\n';

module.exports = (config) =>
  withMainActivity(config, (activity) => {
    const source = activity.modResults.contents;
    if (source.includes(LINE)) return activity;
    if (activity.modResults.language !== 'kt' || !AFTER.test(source) || !source.includes('import android.os.Build')) {
      throw new Error('hide-in-recents: MainActivity is not the one it knows. Look at it before shipping.');
    }
    activity.modResults.contents = source.replace(AFTER, (found) => found + LINE);
    return activity;
  });
