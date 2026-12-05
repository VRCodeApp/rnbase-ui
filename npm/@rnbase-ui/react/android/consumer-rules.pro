# Android OTP uses the producing stock InputConnection operation to distinguish
# a queued composing deletion from the next independent Backspace.
-keep class com.facebook.react.views.textinput.ReactEditTextInputConnectionWrapper {
  boolean setComposingText(java.lang.CharSequence, int);
  boolean commitText(java.lang.CharSequence, int);
  boolean endBatchEdit();
}
