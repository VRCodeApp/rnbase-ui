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
            if (Arrays.equals(options, new String[] {"a", "b"})) {
                label = "b";
                value = AutofillValue.forList(1);
            } else if (Arrays.equals(options, new String[] {"United States", "Canada"})) {
                label = "Canada";
                value = AutofillValue.forList(1);
            }
        } else if (node.isFocused() && node.getAutofillType() == View.AUTOFILL_TYPE_TEXT) {
            if ("Fixture Combobox".equals(node.getHint())) label = "b";
            if ("Fixture Autocomplete".equals(node.getHint())) label = "beta";
            if (label != null) value = AutofillValue.forText(label);
        }
        if (value != null) {
            RemoteViews row = new RemoteViews(getPackageName(), android.R.layout.simple_list_item_1);
            row.setTextViewText(android.R.id.text1, "RN fixture fill " + label);
            Log.i("RnFixtureFill", "offer " + label + " type=" + node.getAutofillType()
                    + " hints=" + Arrays.toString(node.getAutofillHints())
                    + " options=" + Arrays.toString(node.getAutofillOptions()));
            return new Dataset.Builder(row).setValue(node.getAutofillId(), value).build();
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
