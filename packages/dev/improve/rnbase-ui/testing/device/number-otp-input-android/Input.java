import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.MotionEvent;
import java.lang.reflect.Method;

/**
 * Injects the input that the shell's input command cannot express: a mouse wheel with both axes and
 * Shift, and a vertical drag by one or two fingers.
 *
 * <pre>
 * Input wheel x y vscroll hscroll shift(0|1)
 * Input drag fingers(1|2) x y dx dy
 * Input two x1 y1 x2 y2    (second finger down while the first is down; the first lifts first)
 * </pre>
 */
public final class Input {
  private static Object manager;
  private static Method inject;

  public static void main(String[] args) throws Exception {
    Class<?> type = Class.forName("android.hardware.input.InputManagerGlobal");
    manager = type.getMethod("getInstance").invoke(null);
    inject = type.getMethod("injectInputEvent", InputEvent.class, int.class);
    if ("wheel".equals(args[0])) {
      wheel(f(args[1]), f(args[2]), f(args[3]), f(args[4]), "1".equals(args[5]));
    } else if ("drag".equals(args[0])) {
      drag(Integer.parseInt(args[1]), f(args[2]), f(args[3]), f(args[4]), f(args[5]));
    } else if ("two".equals(args[0])) {
      two(f(args[1]), f(args[2]), f(args[3]), f(args[4]));
    } else {
      throw new IllegalArgumentException("Use Input wheel|drag|two");
    }
  }

  private static float f(String value) {
    return Float.parseFloat(value);
  }

  private static void send(MotionEvent motion) throws Exception {
    try {
      if (!Boolean.TRUE.equals(inject.invoke(manager, motion, 2))) {
        throw new IllegalStateException("Android rejected " + motion);
      }
    } finally {
      motion.recycle();
    }
  }

  private static void wheel(float x, float y, float vertical, float horizontal, boolean shift)
      throws Exception {
    MotionEvent.PointerProperties pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    MotionEvent.PointerCoords coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    coords.setAxisValue(MotionEvent.AXIS_VSCROLL, vertical);
    coords.setAxisValue(MotionEvent.AXIS_HSCROLL, horizontal);
    long now = SystemClock.uptimeMillis();
    send(MotionEvent.obtain(now, now, MotionEvent.ACTION_SCROLL, 1,
        new MotionEvent.PointerProperties[] {pointer}, new MotionEvent.PointerCoords[] {coords},
        shift ? KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON : 0, 0, 1, 1, 0, 0,
        InputDevice.SOURCE_MOUSE, 0));
  }

  private static void drag(int fingers, float x, float y, float dx, float dy) throws Exception {
    MotionEvent.PointerProperties[] pointers = new MotionEvent.PointerProperties[fingers];
    MotionEvent.PointerCoords[] coords = new MotionEvent.PointerCoords[fingers];
    for (int i = 0; i < fingers; i++) {
      pointers[i] = new MotionEvent.PointerProperties();
      pointers[i].id = i;
      pointers[i].toolType = MotionEvent.TOOL_TYPE_FINGER;
      coords[i] = new MotionEvent.PointerCoords();
      coords[i].x = x + i * 120;
      coords[i].y = y;
      coords[i].pressure = 1;
      coords[i].size = 1;
    }
    long started = SystemClock.uptimeMillis();
    touch(started, MotionEvent.ACTION_DOWN, 1, pointers, coords);
    Thread.sleep(30);
    if (fingers == 2) {
      touch(started, MotionEvent.ACTION_POINTER_DOWN | (1 << MotionEvent.ACTION_POINTER_INDEX_SHIFT),
          2, pointers, coords);
    }
    int steps = 20;
    for (int step = 1; step <= steps; step++) {
      Thread.sleep(25);
      for (int i = 0; i < fingers; i++) {
        coords[i].x = x + i * 120 + dx * step / steps;
        coords[i].y = y + dy * step / steps;
      }
      touch(started, MotionEvent.ACTION_MOVE, fingers, pointers, coords);
    }
    // Rest before lifting, so a scroll view does not fling.
    Thread.sleep(300);
    touch(started, MotionEvent.ACTION_MOVE, fingers, pointers, coords);
    if (fingers == 2) {
      touch(started, MotionEvent.ACTION_POINTER_UP | (1 << MotionEvent.ACTION_POINTER_INDEX_SHIFT),
          2, pointers, coords);
    }
    touch(started, MotionEvent.ACTION_UP, 1, pointers, coords);
  }

  private static void two(float x, float y, float otherX, float otherY) throws Exception {
    MotionEvent.PointerProperties[] pointers = new MotionEvent.PointerProperties[2];
    MotionEvent.PointerCoords[] coords = new MotionEvent.PointerCoords[2];
    for (int i = 0; i < 2; i++) {
      pointers[i] = new MotionEvent.PointerProperties();
      pointers[i].id = i;
      pointers[i].toolType = MotionEvent.TOOL_TYPE_FINGER;
      coords[i] = new MotionEvent.PointerCoords();
      coords[i].x = i == 0 ? x : otherX;
      coords[i].y = i == 0 ? y : otherY;
      coords[i].pressure = 1;
      coords[i].size = 1;
    }
    long started = SystemClock.uptimeMillis();
    int second = 1 << MotionEvent.ACTION_POINTER_INDEX_SHIFT;
    touch(started, MotionEvent.ACTION_DOWN, 1, pointers, coords);
    Thread.sleep(60);
    touch(started, MotionEvent.ACTION_POINTER_DOWN | second, 2, pointers, coords);
    Thread.sleep(150);
    touch(started, MotionEvent.ACTION_POINTER_UP, 2, pointers, coords);
    Thread.sleep(150);
    touch(started, MotionEvent.ACTION_UP, 1,
        new MotionEvent.PointerProperties[] {pointers[1]}, new MotionEvent.PointerCoords[] {coords[1]});
  }

  private static void touch(long started, int action, int count,
      MotionEvent.PointerProperties[] pointers, MotionEvent.PointerCoords[] coords) throws Exception {
    send(MotionEvent.obtain(started, SystemClock.uptimeMillis(), action, count, pointers, coords,
        0, 0, 1, 1, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0));
  }
}
