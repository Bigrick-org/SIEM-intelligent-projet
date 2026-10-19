"""XGBoost with the labels as names.

XGBClassifier wants the labels as 0..n-1. LabelledXGBClassifier encodes them on the way in and decodes them on the
way out, so score_model(), the confusion matrix and predict_threats.py see a model like those of scikit-learn
(classes_, predict, predict_proba). It has its own module so that a saved model names it here whichever script saved
it: a class defined in a script run with python -m is pickled as __main__.<class>, which no other script can load.
"""

import numpy as np
from sklearn.base import BaseEstimator, ClassifierMixin
from sklearn.preprocessing import LabelEncoder
from xgboost import XGBClassifier


class LabelledXGBClassifier(ClassifierMixin, BaseEstimator):
    def __init__(self, n_estimators=200, tree_method="hist", random_state=None, n_jobs=-1):
        self.n_estimators = n_estimators
        self.tree_method = tree_method
        self.random_state = random_state
        self.n_jobs = n_jobs

    def fit(self, x, y, sample_weight=None):
        self.encoder_ = LabelEncoder().fit(y)
        self.model_ = XGBClassifier(n_estimators=self.n_estimators, tree_method=self.tree_method,
                                    random_state=self.random_state, n_jobs=self.n_jobs)
        self.model_.fit(x, self.encoder_.transform(y), sample_weight=sample_weight)
        self.classes_ = self.encoder_.classes_
        return self

    def predict(self, x):
        return self.encoder_.inverse_transform(np.asarray(self.model_.predict(x)).astype(int))

    def predict_proba(self, x):
        return self.model_.predict_proba(x)

    @property
    def feature_importances_(self):
        return self.model_.feature_importances_
