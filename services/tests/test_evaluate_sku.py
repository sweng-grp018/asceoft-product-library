import pytest

from evaluate_sku import build_catalog_index, compute_metrics, rank_skus


def test_rank_skus_uses_max_similarity_across_references():
    catalog = build_catalog_index({
        "SKU-A": [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]],
        "SKU-B": [[0.6, 0.8, 0.0]],
        "SKU-C": [[0.0, 0.0, 1.0]],
    })
    ranked = rank_skus([0.0, 1.0, 0.0], catalog)
    assert ranked[0][0] == "SKU-A"
    assert ranked[0][1] == pytest.approx(1.0)
    assert [sku for sku, _ in ranked] == ["SKU-A", "SKU-B", "SKU-C"]


def test_compute_metrics_top1_top3_and_unknown_rejection():
    catalog = build_catalog_index({
        "SKU-1": [[1.0, 0.0, 0.0, 0.0]],
        "SKU-2": [[0.0, 1.0, 0.0, 0.0]],
        "SKU-3": [[0.0, 0.0, 1.0, 0.0]],
        "SKU-4": [[0.0, 0.0, 0.0, 1.0]],
    })

    registered = [
        ("SKU-1", [0.95, 0.1, 0.0, 0.0]),  # Top-1 & Top-3 & >= 0.78
        ("SKU-2", [0.85, 0.5, 0.1, 0.0]),  # Top-1 is SKU-1, Top-3 includes SKU-2
    ]
    unknown = [
        [0.5, 0.5, 0.5, 0.5],  # max sim = 0.5 < 0.78 -> rejected
        [0.9, 0.1, 0.0, 0.0],  # max sim > 0.78 -> false positive
    ]

    metrics = compute_metrics(registered, unknown, catalog, threshold=0.78)
    assert metrics["top1Accuracy"] == pytest.approx(0.5)
    assert metrics["top1ThresholdedAccuracy"] == pytest.approx(0.5)
    assert metrics["top3Accuracy"] == pytest.approx(1.0)
    assert metrics["unknownRejectionRate"] == pytest.approx(0.5)
    assert metrics["falsePositiveRate"] == pytest.approx(0.5)
