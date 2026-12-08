package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.View;
import android.widget.EditText;
import com.facebook.react.views.scroll.ReactHorizontalScrollView;
import com.facebook.react.views.scroll.ReactScrollView;
import java.util.List;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE)
public class ScrollHoldTest {
  @Test public void holdsEveryEnclosingScrollViewAndRestoresOnlyThoseItDisabled() {
    Activity activity = Robolectric.buildActivity(Activity.class).setup().get();
    ReactScrollView page = new ReactScrollView(activity);
    ReactHorizontalScrollView row = new ReactHorizontalScrollView(activity);
    ReactScrollView locked = new ReactScrollView(activity);
    EditText editor = new EditText(activity);
    locked.addView(editor);
    row.addView(locked);
    page.addView(row);
    locked.setScrollEnabled(false);

    List<View> held = RnbaseScrollHold.disableAncestorScroll(editor);
    assertEquals(List.of(row, page), held);
    assertFalse(page.getScrollEnabled());
    assertFalse(row.getScrollEnabled());

    RnbaseScrollHold.restoreScroll(held);
    assertTrue(page.getScrollEnabled());
    assertTrue(row.getScrollEnabled());
    // The application's own lock is not this hold's to release.
    assertFalse(locked.getScrollEnabled());
  }
}
