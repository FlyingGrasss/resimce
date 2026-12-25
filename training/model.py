"""The model: TF-IDF of words and characters plus emoji identity, then logistic regression."""

import warnings
from collections import Counter, defaultdict

import numpy as np
from scipy.sparse import hstack
from sklearn.exceptions import ConvergenceWarning
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score

import common as c

# A feature must occur in this many separate text groups. This keeps rare raw tokens
# (names, handles, quotes) out of the exported vocabulary.
BLOCKS = {
    "word": (c.word_features, 8, 6000),
    "char": (c.char_features, 12, 6000),
    "emoji": (c.emoji_features, 3, 2000),
}
C_VALUES = (0.5, 1.0, 2.0)
# Chosen with cross-validation inside the training part. export.py folds it into the weights.
EMOJI_SCALE = 2.0


def class_weights(labels):
    """Square root of the balanced weights: helps rare senses without over-predicting them."""
    counts = Counter(labels)
    return {k: (len(labels) / len(counts) / n) ** 0.5 for k, n in counts.items()}


def vocabulary(rows, features, min_groups, limit):
    groups = defaultdict(set)
    for row in rows:
        for feature in set(features(row)):
            groups[feature].add(row["group"])
    kept = sorted((f for f, g in groups.items() if len(g) >= min_groups), key=lambda f: (-len(groups[f]), f))
    return sorted(kept[:limit])


class SenseModel:
    def __init__(self, strength):
        self.strength = strength

    def fit(self, rows, labels):
        self.vectorizers = {}
        for name, (features, min_groups, limit) in BLOCKS.items():
            vocab = vocabulary(rows, features, min_groups, limit)
            if not vocab:
                raise ValueError(f"No {name} feature occurs in {min_groups} groups; more labels are needed.")
            weighted = name != "emoji"
            self.vectorizers[name] = TfidfVectorizer(
                analyzer=features, vocabulary=vocab, sublinear_tf=weighted, use_idf=weighted,
                norm="l2" if weighted else None, binary=not weighted,
            ).fit(rows)
        self.classifier = LogisticRegression(C=self.strength, class_weight=class_weights(labels), max_iter=2000)
        with warnings.catch_warnings():
            warnings.simplefilter("error", ConvergenceWarning)
            self.classifier.fit(self.matrix(rows), labels)
        self.classes = list(self.classifier.classes_)
        return self

    def matrix(self, rows):
        return hstack([v.transform(rows) * (EMOJI_SCALE if name == "emoji" else 1.0)
                       for name, v in self.vectorizers.items()]).tocsr()

    def probabilities(self, rows):
        return self.classifier.predict_proba(self.matrix(rows))

    def predict(self, rows):
        return [self.classes[i] for i in np.argmax(self.probabilities(rows), axis=1)]


def macro_f1(truth, predicted):
    return f1_score(truth, predicted, labels=sorted(set(truth)), average="macro", zero_division=0)
