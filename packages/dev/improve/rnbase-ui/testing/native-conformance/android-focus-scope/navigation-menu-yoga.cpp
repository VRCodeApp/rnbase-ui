#include <yoga/Yoga.h>

#include <iostream>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

// Input consists of committed Fabric tags, parent tags and supported style keys.
// No test case IDs or measured dimensions are passed to the Yoga process.
static void apply(YGNodeRef node, const std::string& key, const std::string& value) {
  if (key == "display") {
    YGNodeStyleSetDisplay(node, value == "none" ? YGDisplayNone : YGDisplayFlex);
  } else if (key == "position") {
    YGNodeStyleSetPositionType(node, value == "absolute" ? YGPositionTypeAbsolute : YGPositionTypeRelative);
  } else if (key == "flexDirection") {
    YGNodeStyleSetFlexDirection(node, value == "row" ? YGFlexDirectionRow : YGFlexDirectionColumn);
  } else if (key == "flexWrap") {
    YGNodeStyleSetFlexWrap(node, value == "wrap" ? YGWrapWrap : YGWrapNoWrap);
  } else if (key == "direction") {
    YGNodeStyleSetDirection(node, value == "rtl" ? YGDirectionRTL : YGDirectionLTR);
  } else if (key == "justifyContent") {
    YGNodeStyleSetJustifyContent(node, value == "flex-end" ? YGJustifyFlexEnd :
        value == "center" ? YGJustifyCenter : YGJustifyFlexStart);
  } else if (key == "alignItems" || key == "alignSelf") {
    auto align = value == "flex-start" ? YGAlignFlexStart : value == "flex-end" ? YGAlignFlexEnd :
        value == "center" ? YGAlignCenter : YGAlignStretch;
    (key == "alignItems" ? YGNodeStyleSetAlignItems : YGNodeStyleSetAlignSelf)(node, align);
  } else if (key == "boxSizing") {
    YGNodeStyleSetBoxSizing(node, value == "content-box" ? YGBoxSizingContentBox : YGBoxSizingBorderBox);
  } else if (key == "overflow") {
    YGNodeStyleSetOverflow(node, value == "scroll" ? YGOverflowScroll :
        value == "hidden" ? YGOverflowHidden : YGOverflowVisible);
  } else {
    const float n = std::stof(value);
    const bool percent = value.ends_with('%');
    if (key == "width") {
      (percent ? YGNodeStyleSetWidthPercent : YGNodeStyleSetWidth)(node, n);
    } else if (key == "height") {
      (percent ? YGNodeStyleSetHeightPercent : YGNodeStyleSetHeight)(node, n);
    } else if (key == "minWidth") {
      (percent ? YGNodeStyleSetMinWidthPercent : YGNodeStyleSetMinWidth)(node, n);
    } else if (key == "maxHeight") {
      (percent ? YGNodeStyleSetMaxHeightPercent : YGNodeStyleSetMaxHeight)(node, n);
    } else if (key == "flex") {
      YGNodeStyleSetFlex(node, n);
    } else if (key == "flexShrink") {
      YGNodeStyleSetFlexShrink(node, n);
    } else if (key == "flexGrow") {
      YGNodeStyleSetFlexGrow(node, n);
    } else if (key == "columnGap") {
      YGNodeStyleSetGap(node, YGGutterColumn, n);
    } else if (key == "borderWidth") {
      YGNodeStyleSetBorder(node, YGEdgeAll, n);
    } else if (key.starts_with("padding")) {
      static const std::unordered_map<std::string, YGEdge> edges{
        {"padding", YGEdgeAll}, {"paddingTop", YGEdgeTop}, {"paddingBottom", YGEdgeBottom},
        {"paddingLeft", YGEdgeLeft}, {"paddingRight", YGEdgeRight},
        {"paddingStart", YGEdgeStart}, {"paddingEnd", YGEdgeEnd},
        {"paddingHorizontal", YGEdgeHorizontal}, {"paddingVertical", YGEdgeVertical},
      };
      (percent ? YGNodeStyleSetPaddingPercent : YGNodeStyleSetPadding)(node, edges.at(key), n);
    } else if (key == "margin") {
      (percent ? YGNodeStyleSetMarginPercent : YGNodeStyleSetMargin)(node, YGEdgeAll, n);
    } else {
      const std::unordered_map<std::string, YGEdge> edges{
        {"left", YGEdgeLeft}, {"top", YGEdgeTop}, {"right", YGEdgeRight}, {"bottom", YGEdgeBottom},
      };
      (percent ? YGNodeStyleSetPositionPercent : YGNodeStyleSetPosition)(node, edges.at(key), n);
    }
  }
}

int main() {
  int width, height, count;
  if (!(std::cin >> width >> height >> count) || count < 1) return 1;
  auto config = YGConfigNew();
  YGConfigSetErrata(config, YGErrataAll);
  YGConfigSetPointScaleFactor(config, 1);
  std::unordered_map<int, YGNodeRef> byTag;
  std::vector<std::pair<int, YGNodeRef>> nodes;
  for (int i = 0; i < count; ++i) {
    int tag, parent, size;
    if (!(std::cin >> tag >> parent >> size)) return 1;
    auto node = YGNodeNewWithConfig(config);
    for (int p = 0; p < size; ++p) {
      std::string key, value;
      if (!(std::cin >> key >> value)) return 1;
      apply(node, key, value);
    }
    if (i > 0) {
      auto owner = byTag.at(parent);
      YGNodeInsertChild(owner, node, YGNodeGetChildCount(owner));
    }
    byTag.emplace(tag, node);
    nodes.emplace_back(tag, node);
  }
  auto root = nodes.front().second;
  YGNodeStyleSetWidth(root, width);
  YGNodeStyleSetHeight(root, height);
  YGNodeCalculateLayout(root, width, height, YGDirectionLTR);
  for (auto [tag, node] : nodes) {
    std::cout << tag << ' ' << YGNodeLayoutGetLeft(node) << ' ' << YGNodeLayoutGetTop(node) << ' '
      << YGNodeLayoutGetWidth(node) << ' ' << YGNodeLayoutGetHeight(node) << '\n';
  }
  YGNodeFreeRecursive(root);
  YGConfigFree(config);
}
