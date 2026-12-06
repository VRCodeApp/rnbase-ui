import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;
import java.lang.reflect.Method;

/** Injects a mouse-button press or hover move into the owned Android emulator from its shell. */
public final class MouseInput {
  public static void main(String[] args) throws Exception {
    if ((args.length != 3 && args.length != 4) || !("primary".equals(args[0]) || "secondary".equals(args[0]) || "hover".equals(args[0]))) {
      throw new IllegalArgumentException("Use MouseInput primary|secondary|hover x y [holdMs]");
    }
    long holdMs = args.length == 4 ? Long.parseLong(args[3]) : 0;
    if (holdMs < 0 || (holdMs > 0 && "hover".equals(args[0]))) {
      throw new IllegalArgumentException("A hold interval applies only to a button press");
    }
    Class<?> type = Class.forName("android.hardware.input.InputManagerGlobal");
    Object input = type.getMethod("getInstance").invoke(null);
    Method inject = type.getMethod("injectInputEvent", InputEvent.class, int.class);

    MotionEvent.PointerProperties pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = MotionEvent.TOOL_TYPE_MOUSE;
    MotionEvent.PointerCoords coords = new MotionEvent.PointerCoords();
    coords.x = Float.parseFloat(args[1]);
    coords.y = Float.parseFloat(args[2]);
    if ("hover".equals(args[0])) {
      deliver(input, inject, pointer, coords, SystemClock.uptimeMillis(), MotionEvent.ACTION_HOVER_MOVE, 0);
      return;
    }
    int button = "primary".equals(args[0]) ? MotionEvent.BUTTON_PRIMARY : MotionEvent.BUTTON_SECONDARY;
    long started = SystemClock.uptimeMillis();
    deliver(input, inject, pointer, coords, started, MotionEvent.ACTION_DOWN, button);
    try {
      if (holdMs > 0) Thread.sleep(holdMs);
    } finally {
      deliver(input, inject, pointer, coords, started, MotionEvent.ACTION_UP, 0);
    }
  }

  private static void deliver(
      Object input, Method inject, MotionEvent.PointerProperties pointer,
      MotionEvent.PointerCoords coords, long started, int action, int buttons
  ) throws Exception {
    MotionEvent motion = MotionEvent.obtain(
        started, SystemClock.uptimeMillis(), action, 1,
        new MotionEvent.PointerProperties[] {pointer}, new MotionEvent.PointerCoords[] {coords},
        0, buttons, 1, 1, 0, 0, InputDevice.SOURCE_MOUSE, 0);
    try {
      // WAIT_FOR_FINISH is also used by Android's shell input command.
      if (!Boolean.TRUE.equals(inject.invoke(input, motion, 2))) {
        throw new IllegalStateException("Android rejected mouse action " + action);
      }
    } finally {
      motion.recycle();
    }
  }
}
