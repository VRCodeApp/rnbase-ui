import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;
import java.lang.reflect.Method;

/**
 * One primary mouse press, optionally dragged to a second point, from the emulator shell. A sixth
 * "hover" argument first moves the buttonless pointer onto the target and leaves it there, as a
 * browser click does. A sixth "move" argument only moves the buttonless pointer from the first point
 * to the second, with no press.
 */
public final class MouseGesture {
  public static void main(String[] args) throws Exception {
    float x = Float.parseFloat(args[0]), y = Float.parseFloat(args[1]);
    float toX = Float.parseFloat(args[2]), toY = Float.parseFloat(args[3]);
    long holdMs = Long.parseLong(args[4]);
    Class<?> type = Class.forName("android.hardware.input.InputManagerGlobal");
    Object input = type.getMethod("getInstance").invoke(null);
    Method inject = type.getMethod("injectInputEvent", InputEvent.class, int.class);
    boolean hover = args.length > 5 && args[5].equals("hover");
    long started = SystemClock.uptimeMillis();
    if (args.length > 5 && args[5].equals("move")) {
      for (int step = 0; step <= 10; step++) {
        deliver(input, inject, x + (toX - x) * step / 10, y + (toY - y) * step / 10,
            started, MotionEvent.ACTION_HOVER_MOVE, 0);
        Thread.sleep(40);
      }
      return;
    }
    if (hover) {
      for (int step = 2; step >= 0; step--) {
        deliver(input, inject, x - step, y, started, MotionEvent.ACTION_HOVER_MOVE, 0);
        Thread.sleep(50);
      }
      Thread.sleep(250);
      started = SystemClock.uptimeMillis();
    }
    deliver(input, inject, x, y, started, MotionEvent.ACTION_DOWN, MotionEvent.BUTTON_PRIMARY);
    int steps = x == toX && y == toY ? 0 : 10;
    Thread.sleep(holdMs);
    for (int step = 1; step <= steps; step++) {
      deliver(input, inject, x + (toX - x) * step / steps, y + (toY - y) * step / steps,
          started, MotionEvent.ACTION_MOVE, MotionEvent.BUTTON_PRIMARY);
      Thread.sleep(16);
    }
    deliver(input, inject, toX, toY, started, MotionEvent.ACTION_UP, 0);
    if (hover) {
      Thread.sleep(50);
      deliver(input, inject, toX, toY, started, MotionEvent.ACTION_HOVER_MOVE, 0);
    }
  }

  private static void deliver(
      Object input, Method inject, float x, float y, long started, int action, int buttons)
      throws Exception {
    MotionEvent.PointerProperties pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    MotionEvent.PointerCoords coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    MotionEvent motion = MotionEvent.obtain(
        started, SystemClock.uptimeMillis(), action, 1,
        new MotionEvent.PointerProperties[] {pointer}, new MotionEvent.PointerCoords[] {coords},
        0, buttons, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
    try {
      if (!Boolean.TRUE.equals(inject.invoke(input, motion, 2))) {
        throw new IllegalStateException("Android rejected mouse action " + action);
      }
    } finally {
      motion.recycle();
    }
  }
}
