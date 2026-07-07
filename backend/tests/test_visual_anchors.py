from models.visual_anchors import VISUAL_ANCHORS, get_visual_anchor, list_visual_anchors


def test_visual_anchors_contains_classic():
    assert "clifford_classic" in VISUAL_ANCHORS


def test_get_visual_anchor_returns_copy():
    anchor = get_visual_anchor("clifford_classic")
    assert anchor is not None
    assert anchor["family"] == "clifford"
    assert anchor["name"] == "Clifford 经典"


def test_get_visual_anchor_unknown_returns_none():
    assert get_visual_anchor("not-an-anchor") is None


def test_list_visual_anchors_returns_all():
    anchors = list_visual_anchors()
    assert len(anchors) == len(VISUAL_ANCHORS)
    assert all("id" in a and "name" in a and "family" in a and "params" in a for a in anchors)
