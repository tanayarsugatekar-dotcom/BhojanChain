from collections.abc import Callable, Sequence
from typing import TypeVar

T = TypeVar("T")
K = TypeVar("K")


# --- Merge Sort algorithm: start ---
def merge_sort(items: Sequence[T], key: Callable[[T], K]) -> list[T]:
    """Return a stable merge-sorted copy of items."""
    if len(items) < 2:
        return list(items)

    middle = len(items) // 2
    left = merge_sort(items[:middle], key)
    right = merge_sort(items[middle:], key)
    merged: list[T] = []
    left_index = right_index = 0

    while left_index < len(left) and right_index < len(right):
        if key(right[right_index]) < key(left[left_index]):
            merged.append(right[right_index])
            right_index += 1
        else:
            merged.append(left[left_index])
            left_index += 1

    merged.extend(left[left_index:])
    merged.extend(right[right_index:])
    return merged
# --- Merge Sort algorithm: end ---
