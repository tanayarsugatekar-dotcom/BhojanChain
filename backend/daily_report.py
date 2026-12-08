"""Scheduled entry point for generating the previous day's admin report."""
import json

from reporting import generate_daily_report


if __name__ == "__main__":
    print(json.dumps(generate_daily_report(), sort_keys=True))
