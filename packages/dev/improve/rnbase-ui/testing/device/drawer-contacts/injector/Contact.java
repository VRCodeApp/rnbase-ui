import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;
import java.lang.reflect.Method;

/**
 * Injects one primary contact with exact sample times through Android's input pipeline.
 *
 * <p>Usage: Contact finger|mouse|secondary-mouse|stylus t,x,y [t,x,y ...] where t is milliseconds
 * from the down sample and x and y are screen pixels. The first sample is the down, the last the up,
 * and every sample between them is a move.
 *
 * <p>{@code Contact hover t,x,y [t,x,y ...]} moves a mouse with no button held: every sample is a
 * hover move, so the pointer stays at the last position afterwards. A hover sample may end in
 * {@code ,d} or {@code ,u} to press or release the primary button there, so one run can click an
 * exact time after the pointer arrived.
 */
public final class Contact {
  public static void main(String[] args) throws Exception {
    int source;
    int tool;
    boolean hover = args[0].equals("hover");
    boolean secondary = args[0].equals("secondary-mouse");
    switch (args[0]) {
      case "finger":
        source = InputDevice.SOURCE_TOUCHSCREEN;
        tool = MotionEvent.TOOL_TYPE_FINGER;
        break;
      case "hover":
      case "mouse":
      case "secondary-mouse":
        source = InputDevice.SOURCE_MOUSE;
        tool = MotionEvent.TOOL_TYPE_MOUSE;
        break;
      case "stylus":
        source = InputDevice.SOURCE_STYLUS;
        tool = MotionEvent.TOOL_TYPE_STYLUS;
        break;
      default:
        throw new IllegalArgumentException(args[0]);
    }
    Class<?> global = Class.forName("android.hardware.input.InputManagerGlobal");
    Object manager = global.getMethod("getInstance").invoke(null);
    Method inject = global.getMethod("injectInputEvent", InputEvent.class, int.class);
    long downTime = 0;
    for (int index = 1; index < args.length; index++) {
      String[] parts = args[index].split(",");
      long offset = Long.parseLong(parts[0]);
      float x = Float.parseFloat(parts[1]);
      float y = Float.parseFloat(parts[2]);
      boolean down = index == 1;
      boolean up = index == args.length - 1;
      if (down) downTime = SystemClock.uptimeMillis();
      long wait = downTime + offset - SystemClock.uptimeMillis();
      if (wait > 0) Thread.sleep(wait);
      String button = parts.length > 3 ? parts[3] : "";
      if (button.equals("d")) downTime = SystemClock.uptimeMillis() - offset;
      int action =
          button.equals("d") ? MotionEvent.ACTION_DOWN
              : button.equals("u") ? MotionEvent.ACTION_UP
              : hover ? MotionEvent.ACTION_HOVER_MOVE
              : down ? MotionEvent.ACTION_DOWN : up ? MotionEvent.ACTION_UP : MotionEvent.ACTION_MOVE;
      int pressedButton = secondary ? MotionEvent.BUTTON_SECONDARY : MotionEvent.BUTTON_PRIMARY;
      int buttons =
          button.equals("d") || source == InputDevice.SOURCE_MOUSE && !up && !hover
              ? pressedButton
              : 0;
      MotionEvent.PointerProperties properties = new MotionEvent.PointerProperties();
      properties.id = 0;
      properties.toolType = tool;
      MotionEvent.PointerCoords coords = new MotionEvent.PointerCoords();
      coords.x = x;
      coords.y = y;
      coords.pressure = button.equals("d") || !up && !hover ? 1 : 0;
      coords.size = 1;
      MotionEvent event =
          MotionEvent.obtain(
              downTime,
              downTime + offset,
              action,
              1,
              new MotionEvent.PointerProperties[] {properties},
              new MotionEvent.PointerCoords[] {coords},
              0,
              buttons,
              1,
              1,
              0,
              0,
              source,
              0);
      // Wait for the event to finish dispatching before the next sample.
      if (!(boolean) inject.invoke(manager, event, 2)) {
        throw new IllegalStateException("Injection refused at sample " + index);
      }
      event.recycle();
    }
  }
}
