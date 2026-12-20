# Notifications and payments are mocked

There is no push, SMS or email delivery: every Notification (Blasts, Auto-Reminders, approvals, cancellations, comments) is only written to an in-app inbox, and a background scheduler in the API creates the time-based ones. There is no payment processor: Chip In is self-reported and never verified (as in Partiful), and Ticket checkout is a fake flow that always succeeds. This keeps the project runnable locally with no third-party accounts; real delivery or payments would be added behind the same Notification and Ticket interfaces.
