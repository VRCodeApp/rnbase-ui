import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;
import java.lang.reflect.Method;

/**
 * One contact from the emulator shell: tool (mouse, finger or stylus), button (primary or
 * secondary, for the mouse), ending (up or cancel), then points "x,y". The contact goes down on the
 * first point, moves through the others in steps and ends on the last. A point "x,y,released" is
 * reached in one move with no mouse button held, as after a lost button release. A point
 * "x,y,jump" is reached in one move too.
 */
public final class Contact {
  private static Object input;
  private static Method inject;
  private static int tool;
  private static int source;

  public static void main(String[] args) throws Exception {
    Class<?> type = Class.forName("android.hardware.input.InputManagerGlobal");
    input = type.getMethod("getInstance").invoke(null);
    inject = type.getMethod("injectInputEvent", InputEvent.class, int.class);
    boolean mouse = args[0].equals("mouse");
    tool = mouse ? MotionEvent.TOOL_TYPE_MOUSE
        : args[0].equals("stylus") ? MotionEvent.TOOL_TYPE_STYLUS : MotionEvent.TOOL_TYPE_FINGER;
    source = mouse ? InputDevice.SOURCE_MOUSE
        : args[0].equals("stylus") ? InputDevice.SOURCE_STYLUS : InputDevice.SOURCE_TOUCHSCREEN;
    int button = !mouse ? 0
        : args[1].equals("secondary") ? MotionEvent.BUTTON_SECONDARY : MotionEvent.BUTTON_PRIMARY;
    int ending = args[2].equals("cancel") ? MotionEvent.ACTION_CANCEL : MotionEvent.ACTION_UP;
    long started = SystemClock.uptimeMillis();
    String[] point = args[3].split(",");
    float x = Float.parseFloat(point[0]), y = Float.parseFloat(point[1]);
    deliver(x, y, started, MotionEvent.ACTION_DOWN, button);
    Thread.sleep(150);
    for (int index = 4; index < args.length; index++) {
      point = args[index].split(",");
      float toX = Float.parseFloat(point[0]), toY = Float.parseFloat(point[1]);
      String kind = point.length > 2 ? point[2] : "";
      int held = kind.equals("released") ? 0 : button;
      int steps = kind.isEmpty() ? 10 : 1;
      for (int step = 1; step <= steps; step++) {
        deliver(x + (toX - x) * step / steps, y + (toY - y) * step / steps,
            started, MotionEvent.ACTION_MOVE, held);
        Thread.sleep(16);
      }
      x = toX;
      y = toY;
      Thread.sleep(250);
    }
    deliver(x, y, started, ending, 0);
  }

  private static void deliver(float x, float y, long started, int action, int buttons)
      throws Exception {
    MotionEvent.PointerProperties pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = tool;
    MotionEvent.PointerCoords coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    coords.pressure = action == MotionEvent.ACTION_UP ? 0 : 1;
    coords.size = 1;
    MotionEvent motion = MotionEvent.obtain(
        started, SystemClock.uptimeMillis(), action, 1,
        new MotionEvent.PointerProperties[] {pointer}, new MotionEvent.PointerCoords[] {coords},
        0, buttons, 1, 1, 0, 0, source, 0);
    try {
      if (!Boolean.TRUE.equals(inject.invoke(input, motion, 2))) {
        throw new IllegalStateException("Android rejected action " + action);
      }
    } finally {
      motion.recycle();
    }
  }
}
