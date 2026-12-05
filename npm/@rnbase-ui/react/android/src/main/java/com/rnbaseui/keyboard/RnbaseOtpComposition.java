package com.rnbaseui.keyboard;

import android.text.Editable;
import android.text.InputFilter;
import android.text.NoCopySpan;
import android.text.SpanWatcher;
import android.text.Spannable;
import android.text.Spanned;
import android.text.TextWatcher;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.inputmethod.BaseInputConnection;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.uimanager.UIManagerHelper;
import java.util.ArrayList;
import java.util.Arrays;

/** Observes IME marks on the stock editor without replacing its InputConnection. */
final class RnbaseOtpComposition implements InputFilter, TextWatcher, SpanWatcher, NoCopySpan {
  static final String EVENT = "topOtpComposition";

  interface Listener {
    void onPhase(String phase, String text);
  }

  private final ReactEditText input;
  private final Listener listener;
  private final ViewTreeObserver focusObserver;
  private final ViewTreeObserver.OnGlobalFocusChangeListener focusListener = this::onFocusChanged;
  private final Runnable checkEnd = this::finishIfUnmarked;
  private RnbaseOtpBatchBackspace batchBackspace;
  private Editable buffer;
  private boolean composing;

  RnbaseOtpComposition(ReactEditText input, Listener listener) {
    this.input = input;
    this.listener = listener;
    InputFilter[] filters = input.getFilters();
    InputFilter[] next = Arrays.copyOf(filters, filters.length + 1);
    next[filters.length] = this;
    input.setFilters(next);
    input.addTextChangedListener(this);
    focusObserver = input.getViewTreeObserver();
    focusObserver.addOnGlobalFocusChangeListener(focusListener);
    watch(input.getText());
  }

  @Override
  public CharSequence filter(CharSequence source, int start, int end, Spanned dest,
      int destStart, int destEnd) {
    if (batchBackspace != null) {
      batchBackspace.onReplacement(composing && start == end && destStart < destEnd, end - start);
    }
    // A second edit can start inside the same platform batch, before the empty finish runs.
    if (start < end && dest.length() == 0) finishIfUnmarked();
    // BaseInputConnection marks the replacement before Editable.replace. Announce ownership
    // before the stock TextWatcher publishes onChange for the same mutation.
    if (source instanceof Spanned && start < end) {
      Spanned marked = (Spanned) source;
      for (Object span : marked.getSpans(start, end, Object.class)) {
        if ((marked.getSpanFlags(span) & Spanned.SPAN_COMPOSING) != 0) {
          begin();
          break;
        }
      }
    }
    return null;
  }

  @Override public void beforeTextChanged(CharSequence text, int start, int count, int after) {}
  @Override public void onTextChanged(CharSequence text, int start, int before, int count) {}

  @Override
  public void afterTextChanged(Editable text) {
    watch(text);
    // commitText can replace the composing text before it settles. The RN listener
    // registered ahead of us has already sent that final onChange by this point.
    if (composing && text.length() == 0) {
      scheduleFinish(text);
    } else {
      finishIfUnmarked();
    }
  }

  @Override public void onSpanAdded(Spannable text, Object what, int start, int end) {
    checkSpans(text);
  }

  @Override public void onSpanChanged(Spannable text, Object what, int oldStart, int oldEnd,
      int newStart, int newEnd) {
    checkSpans(text);
  }

  @Override public void onSpanRemoved(Spannable text, Object what, int start, int end) {
    checkSpans(text);
  }

  private void watch(Editable text) {
    if (buffer == text) return;
    Editable previous = buffer;
    buffer = text;
    if (previous != null) previous.removeSpan(this);
    if (text != null) {
      text.setSpan(this, 0, text.length(), Spanned.SPAN_INCLUSIVE_INCLUSIVE);
      checkSpans(text);
    }
  }

  private void checkSpans(Spannable text) {
    if (text != buffer) return;
    if (hasMark(text)) {
      begin();
    } else if (composing) {
      // setComposingText temporarily removes its old mark before copying the new one.
      // An unchanged finishComposingText, however, has no TextWatcher notification.
      scheduleFinish(text);
    }
  }

  private void scheduleFinish(Spannable text) {
    input.removeCallbacks(checkEnd);
    if (text.length() == 0 && input.getHandler() != null) {
      // ReactEditText emits the Backspace inferred from setComposingText("") after its text
      // watchers return. Finish after that key and ahead of the next queued IME operation.
      input.getHandler().postAtFrontOfQueue(checkEnd);
    } else {
      input.post(checkEnd);
    }
  }

  static boolean hasMark(Spannable text) {
    if (text == null) return false;
    int start = BaseInputConnection.getComposingSpanStart(text);
    int end = BaseInputConnection.getComposingSpanEnd(text);
    return start >= 0 && end >= 0 && start != end;
  }

  private void begin() {
    if (!composing && input.isFocused()) {
      composing = true;
      listener.onPhase("start", "");
    }
  }

  private void finishIfUnmarked() {
    if (composing && !hasMark(buffer)) {
      end(input.isFocused() ? "finish" : "cancel", buffer == null ? "" : buffer.toString());
    }
  }

  private void onFocusChanged(View oldFocus, View newFocus) {
    if (oldFocus == input && newFocus != input) end("cancel", "");
  }

  private void end(String phase, String text) {
    input.removeCallbacks(checkEnd);
    if (composing) {
      composing = false;
      listener.onPhase(phase, text);
    }
  }

  boolean hasActiveMark() {
    return composing && hasMark(buffer);
  }

  void setBatchBackspace(View scope, boolean observe) {
    if (observe && batchBackspace == null) {
      var dispatcher = UIManagerHelper.getEventDispatcherForReactTag(
          UIManagerHelper.getReactContext(input), input.getId());
      if (dispatcher != null) batchBackspace = new RnbaseOtpBatchBackspace(input, scope, dispatcher);
    } else if (!observe && batchBackspace != null) {
      batchBackspace.release();
      batchBackspace = null;
    }
  }

  void release() {
    end("cancel", "");
    setBatchBackspace(null, false);
    input.removeTextChangedListener(this);
    if (focusObserver.isAlive()) focusObserver.removeOnGlobalFocusChangeListener(focusListener);
    watch(null);
    ArrayList<InputFilter> filters = new ArrayList<>(Arrays.asList(input.getFilters()));
    if (filters.remove(this)) input.setFilters(filters.toArray(new InputFilter[0]));
  }
}
