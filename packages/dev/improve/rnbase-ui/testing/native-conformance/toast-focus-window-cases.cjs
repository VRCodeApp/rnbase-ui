const groups = {
  "<Toast.Viewport />": {
    "viewport-641": "keeps expanded on mouseleave when focus-visible is inside",
    "viewport-641-outside": "collapses on mouseleave while focus remains outside",
    "viewport-666": "keeps expanded during an active touch swipe even if mouseleave fires",
    "viewport-666-hovered-release":
      "keeps mouse hover expanded when a concurrent short touch swipe ends",
    "viewport-162": "gets focused when F6 is pressed",
    "viewport-180": "focuses first toast upon tab after viewport is focused",
    "viewport-199": "returns focus to previous element when pressing shift+Tab on first toast",
    "viewport-219": "returns focus to previous element when pressing shift+Tab on last toast",
    "viewport-246": "returns focus to previous element when F6 is pressed from inside the viewport",
    "viewport-268": "keeps focus where the viewport moves it on F6 and returns it to the F6 origin",
    "viewport-314":
      "returns focus to the F6 origin when focusing the viewport closes the last toast",
    "viewport-314-fallback":
      "returns past an earlier page button when viewport focus closes the last toast",
    "viewport-350": "does not restore focus on an F6 press prevented by the consumer",
    "viewport-550-f6": "returns focus to the page on F6 after F6 with two providers",
    "viewport-550-tab": "returns focus to the page on shift+Tab after F6 with two providers",
    "viewport-mouse-veto": "keeps focus inside when a mouse-origin return is vetoed",
    "viewport-mouse-empty": "leaves F6 unclaimed after an unrelated click with no toasts",
    "viewport-mouse-unrelated": "does not use a later unrelated click as a Toast origin",
    "viewport-mouse-repeat": "routes a held F6 once after the Add mouse click",
    "viewport-mouse-finger": "clears a pending Toast mouse origin on a later finger contact",
    "viewport-mouse-programmatic":
      "does not attribute a later programmatic toast to an unrelated click",
    "viewport-461-entry":
      "handles F6 in the focused viewport with an F6 origin before other providers",
    "viewport-461-direct":
      "handles F6 in the focused viewport without an F6 origin before other providers",
  },
  "<Toast.Viewport /> › focus management": {
    "viewport-1643": "skips toasts animating out when tabbing into the viewport",
    "viewport-1705": "returns focus to the trigger when every toast is closed",
    "viewport-1780": "leaves focus alone when it is outside the viewport",
    "viewport-1734": "moves focus past toasts animating out when one is closed",
  },
  "<Toast.Viewport /> › real browser input": {
    "viewport-1813": "returns focus to the origin when onClose adds an unmounted replacement toast",
    "viewport-1975": "moves focus to a visible toast when the next one was limited",
    "viewport-2017": "moves focus to a toast that stays open when onClose closes another",
    "viewport-2063": "moves focus to the next toast when the closed toast adds one in onClose",
  },
  "native Toast window focus": {
    "viewport-1643-tail": "skips the held oldest toast after the last visible action",
    "viewport-1643-between": "skips a held toast between two visible roots in both directions",
    "close-control": "hands focus to the next toast after stock Enter activates Close",
    reverse: "traverses every Close and Action in reverse and returns to the captured origin",
    veto: "keeps the focused toast when the consumer vetoes the restore shortcut",
    "viewport-461-veto": "keeps the visited provider focused when F6 return is vetoed",
  },
  "<Toast.Root />": {
    "root-326": "focuses the newly mounted host of an active toast after F6 and Tab",
    "root-648": "moves focus to the next toast when closing in an index-keyed list",
    "root-715": "closes when pressing escape",
    "root-737": "ignores Escape when focus is in portaled content",
  },
};

const filter = new RegExp(process.env.RNBASE_TOAST_FOCUS_FILTER ?? ".");
module.exports = Object.fromEntries(
  Object.entries(groups).flatMap(([suite, cases]) =>
    Object.entries(cases)
      .filter(([id]) => filter.test(id))
      .map(([, title]) => [`${suite} › ${title}`, 1]),
  ),
);
