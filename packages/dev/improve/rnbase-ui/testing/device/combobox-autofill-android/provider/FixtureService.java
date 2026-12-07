package org.rnbaseui.audit.comboboxfill;

import android.app.assist.AssistStructure;
import android.os.CancellationSignal;
import android.service.autofill.AutofillService;
import android.service.autofill.Dataset;
import android.service.autofill.FillCallback;
import android.service.autofill.FillRequest;
import android.service.autofill.FillResponse;
import android.service.autofill.SaveCallback;
import android.service.autofill.SaveRequest;
import android.util.Log;
import android.view.View;
import android.view.autofill.AutofillValue;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Offers the text named by the focused editor's placeholder. "Fixture fill X" targets that editor, and
 * "Fixture fill X over Y" targets an editor that starts with Y.
 * "Fixture anchor X" also sets X on every "Fixture locked" editor in the same window, so the platform
 * attempts to autofill an editor that cannot request suggestions itself.
 */
public class FixtureService extends AutofillService {
    private static final String APP = "com.rnbaseui.hoveraudit";
    private static final String FILL = "Fixture fill ";
    private static final String ANCHOR = "Fixture anchor ";

    @Override
    public void onFillRequest(FillRequest request, CancellationSignal signal, FillCallback callback) {
        AssistStructure tree = request.getFillContexts().get(request.getFillContexts().size() - 1).getStructure();
        if (!APP.equals(tree.getActivityComponent().getPackageName()) || signal.isCanceled()) {
            callback.onSuccess(null);
            return;
        }
        List<AssistStructure.ViewNode> nodes = new ArrayList<>();
        for (int i = 0; i < tree.getWindowNodeCount(); i++) {
            collect(tree.getWindowNodeAt(i).getRootViewNode(), nodes);
        }
        for (AssistStructure.ViewNode node : nodes) {
            String hint = node.getHint();
            if (!node.isFocused() || hint == null || node.getAutofillType() != View.AUTOFILL_TYPE_TEXT) continue;
            boolean anchor = hint.startsWith(ANCHOR);
            if (!anchor && !hint.startsWith(FILL)) continue;
            String value = hint.substring((anchor ? ANCHOR : FILL).length());
            // Offer the row only while the editor holds its starting text, so the picker closes after a
            // fill. Android withholds that text from the structure, so the placeholder names it.
            String current = "";
            int over = value.indexOf(" over ");
            if (over >= 0) {
                current = value.substring(over + " over ".length());
                value = value.substring(0, over);
            }
            RemoteViews row = new RemoteViews(getPackageName(), android.R.layout.simple_list_item_1);
            row.setTextViewText(android.R.id.text1, "RN fixture fill " + value);
            Dataset.Builder result = new Dataset.Builder(row);
            result.setValue(node.getAutofillId(), AutofillValue.forText(value),
                    Pattern.compile(Pattern.quote(current)), row);
            int locked = 0;
            for (AssistStructure.ViewNode other : nodes) {
                if (anchor && other.getHint() != null && other.getHint().startsWith("Fixture locked")) {
                    result.setValue(other.getAutofillId(), AutofillValue.forText(value));
                    Log.i("RnFixtureFill", "locked-target type=" + other.getAutofillType()
                            + " enabled=" + other.isEnabled());
                    locked++;
                }
            }
            Log.i("RnFixtureFill", "offer " + value + " type=" + node.getAutofillType()
                    + " locked=" + locked);
            callback.onSuccess(new FillResponse.Builder().addDataset(result.build()).build());
            return;
        }
        Log.i("RnFixtureFill", "no matching fixture field");
        callback.onSuccess(null);
    }

    private static void collect(AssistStructure.ViewNode node, List<AssistStructure.ViewNode> nodes) {
        nodes.add(node);
        for (int i = 0; i < node.getChildCount(); i++) collect(node.getChildAt(i), nodes);
    }

    @Override
    public void onSaveRequest(SaveRequest request, SaveCallback callback) {
        callback.onSuccess();
    }
}
