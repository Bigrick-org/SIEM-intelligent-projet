"""The long jobs (backend/jobs.py): the retraining of the classifier, the reports for management and the evaluation
of the language models, and the reports once written"""

from contextlib import nullcontext

from fastapi import APIRouter, HTTPException, Query

from backend import ai_analyst, jobs, management_report, reports, runtime, setup
from backend.db import connect
from backend.schemas import Job, JobKind, JobRequest, ReportListing

router = APIRouter(prefix="/api")


def retrain(progress, params):
    """In a process of its own: the training would hold up the API (ml/triage/retrain.py)"""
    result = jobs.run_module(progress, "ml.triage.retrain", ["--job", str(progress.job_id)])
    # The triage page shows the new retraining, and the new model if it was kept
    reports.forget()
    return result


def write_report(progress, params):
    models = runtime.models
    # The work in the background (titles, names of incidents) waits while the report is written
    with models.foreground() if models else nullcontext():
        return management_report.build(models, progress, params["lang"])


def evaluate(progress, params):
    """In a process of its own, with its own connection to the models (ml/evaluation/evaluate_llm.py)"""
    result = jobs.run_module(progress, "ml.evaluation.evaluate_llm", [])
    reports.forget()
    return result


def label(progress, params):
    """In a process of its own: the alerts of the sensor labelled with the flows of CIC-IDS-2017
    (ml/triage/label_alerts.py), the training data of the classifier"""
    return jobs.run_module(progress, "ml.triage.label_alerts", [])


def train(progress, params):
    """In a process of its own: the training of the classifier (ml/triage/train_alert_triage.py). The triage of the
    API takes the new model at its next alerts."""
    result = jobs.run_module(progress, "ml.triage.train_alert_triage", [])
    reports.forget()
    return result


def verdicts(progress, params):
    """The verdicts of the tier 3 model on the alerts, written as an analyst's (backend/ai_analyst.py)"""
    result = ai_analyst.judge_many(progress, params)
    reports.forget()
    return result


WORK = {"retrain": retrain, "report": write_report, "evaluate": evaluate, "label": label, "train": train,
        "pull": setup.pull_model, "verdicts": verdicts}


@router.post("/jobs", response_model=Job)
def start_job(request: JobRequest):
    """Start a job, or give the one of this kind already running"""
    params = {"lang": request.lang} if request.kind == "report" else {"model": request.model} if request.kind == "pull" else {}
    return jobs.get(jobs.start(request.kind, params, WORK[request.kind]))


@router.get("/jobs", response_model=list[Job])
def list_jobs(kind: JobKind | None = None, limit: int = Query(10, ge=1, le=50)):
    """The latest jobs, newest first, without their messages"""
    return jobs.recent(kind, limit)


@router.get("/jobs/{job_id}", response_model=Job)
def get_job(job_id: int, after: int = Query(0, ge=0)):
    """A job, and its messages after the one numbered after: the page asks again with the last one it has"""
    job = jobs.get(job_id, after)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.get("/reports", response_model=list[ReportListing])
def list_reports(limit: int = Query(20, ge=1, le=100)):
    with connect() as connection:
        return management_report.listing(connection, limit)


@router.get("/reports/{report_id}")
def get_report(report_id: int):
    """A report as it was written: its figures, its incidents, its summary and the checks of that summary"""
    with connect() as connection:
        report = management_report.get(connection, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    return report
