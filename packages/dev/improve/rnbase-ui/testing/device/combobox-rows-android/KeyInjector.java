import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyCharacterMap;
import android.view.KeyEvent;
import java.lang.reflect.Method;

/**
 * Inject one hardware KeyEvent with optional SHIFT/CTRL/ALT/META modifiers from the emulator shell.
 * Usage: KeyInjector <keycode> [shift|ctrl|alt|meta...]
 */
public final class KeyInjector {
  public static void main(String[] args) throws Exception {
    int code = KeyEvent.keyCodeFromString("KEYCODE_" + args[0]);
    if (code == KeyEvent.KEYCODE_UNKNOWN) {
      throw new IllegalArgumentException("Unknown key: " + args[0]);
    }
    int meta = 0;
    for (int i = 1; i < args.length; i++) {
      switch (args[i]) {
        case "shift":
          meta |= KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON;
          break;
        case "ctrl":
          meta |= KeyEvent.META_CTRL_ON | KeyEvent.META_CTRL_LEFT_ON;
          break;
        case "alt":
          meta |= KeyEvent.META_ALT_ON | KeyEvent.META_ALT_LEFT_ON;
          break;
        case "meta":
          meta |= KeyEvent.META_META_ON | KeyEvent.META_META_LEFT_ON;
          break;
        default:
          throw new IllegalArgumentException("Unknown modifier: " + args[i]);
      }
    }
    Class<?> type = Class.forName("android.hardware.input.InputManagerGlobal");
    Object input = type.getMethod("getInstance").invoke(null);
    Method inject = type.getMethod("injectInputEvent", InputEvent.class, int.class);
    long now = SystemClock.uptimeMillis();
    for (int action : new int[] {KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP}) {
      KeyEvent event = new KeyEvent(now, SystemClock.uptimeMillis(), action, code, 0, meta,
          KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD);
      if (!Boolean.TRUE.equals(inject.invoke(input, event, 2))) {
        throw new IllegalStateException("Android rejected key " + args[0]);
      }
      Thread.sleep(30);
    }
  }
}
