package org.rnbaseui.audit.autofill;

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
import java.util.Arrays;
import java.util.regex.Pattern;

public class FixtureService extends AutofillService {
    private static final String APP = "com.rnbaseui.hoveraudit";

    @Override
    public void onFillRequest(FillRequest request, CancellationSignal signal, FillCallback callback) {
        AssistStructure tree = request.getFillContexts().get(request.getFillContexts().size() - 1).getStructure();
        if (!APP.equals(tree.getActivityComponent().getPackageName()) || signal.isCanceled()) {
            callback.onSuccess(null);
            return;
        }

        for (int i = 0; i < tree.getWindowNodeCount(); i++) {
            Dataset choice = findDataset(tree.getWindowNodeAt(i).getRootViewNode());
            if (choice != null) {
                callback.onSuccess(new FillResponse.Builder().addDataset(choice).build());
                return;
            }
        }
        Log.i("RnFixtureFill", "no matching fixture field");
        callback.onSuccess(null);
    }

    private Dataset findDataset(AssistStructure.ViewNode node) {
        String label = null;
        AutofillValue value = null;
        if (node.isFocused() && node.getAutofillType() == View.AUTOFILL_TYPE_LIST) {
            CharSequence[] options = node.getAutofillOptions();
            String[] hints = node.getAutofillHints();
            if (hints != null && Arrays.asList(hints).contains("postalCode")
                    && Arrays.equals(options, new String[] {"a", "b"})) {
                label = "unmatched";
                value = AutofillValue.forList(options.length);
            } else if (Arrays.equals(options, new String[] {"a", "b"})) {
                label = "b";
                value = AutofillValue.forList(1);
            } else if (Arrays.equals(options, new String[] {"United States", "Canada"})) {
                label = "Canada";
                value = AutofillValue.forList(1);
            }
        } else if (node.isFocused() && node.getAutofillType() == View.AUTOFILL_TYPE_TEXT) {
            if ("Fixture Combobox".equals(node.getHint())) label = "b";
            if ("Fixture Autocomplete".equals(node.getHint())) label = "beta";
            if ("Fixture Number".equals(node.getHint())) label = "7";
            if ("Fixture Quantity".equals(node.getHint())) label = "42";
            if ("Fixture Clear".equals(node.getHint())) label = "empty";
            if (label != null) value = AutofillValue.forText("empty".equals(label) ? "" : label);
        }
        if (value != null) {
            RemoteViews row = new RemoteViews(getPackageName(), android.R.layout.simple_list_item_1);
            row.setTextViewText(android.R.id.text1, "RN fixture fill " + label);
            Log.i("RnFixtureFill", "offer " + label + " type=" + node.getAutofillType()
                    + " hints=" + Arrays.toString(node.getAutofillHints())
                    + " options=" + Arrays.toString(node.getAutofillOptions()));
            Dataset.Builder result = new Dataset.Builder(row);
            if ("empty".equals(label)) {
                // A clear action must remain selectable with the editor's starting value of 5.
                result.setValue(node.getAutofillId(), value, Pattern.compile("5"), row);
            } else {
                result.setValue(node.getAutofillId(), value);
            }
            return result.build();
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            Dataset found = findDataset(node.getChildAt(i));
            if (found != null) return found;
        }
        return null;
    }

    @Override
    public void onSaveRequest(SaveRequest request, SaveCallback callback) {
        callback.onSuccess();
    }
}
