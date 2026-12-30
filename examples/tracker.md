# Example tracker

The programs below are fictional. Create an actual table in Google Docs with these column headings. The script locates the table by its first row.

| Program | Deadline | Application status | Call status |
| --- | --- | --- | --- |
| Northbridge Research Fellowship | Jan 21, 2030 | Not Started | Open |
| Riverton Computing Internship | Jan 25, 2030 | In Progress | Open |
| Alder Labs Summer Program | Jan 18, 2030 | Submitted | Open |
| Meadow Institute Visiting Scholars | Rolling | Not Started | Open |

Enter fixed dates in English, such as `Jan 21, 2030`. Application statuses beginning with Submitted, Withdrawn, Accepted, or Rejected are skipped, as are closed calls and rolling deadlines. For a live test, substitute dates relative to today in the bot's configured time zone.

### Sample `/deadlines` response on January 20, 2030

```text
Upcoming internship deadlines
Northbridge Research Fellowship · Jan 21, 2030 · 1 day left
Riverton Computing Internship · Jan 25, 2030 · 5 days left
```

### Sample scheduled message for an automatic subscriber

```text
Internship reminder
Northbridge Research Fellowship · Jan 21, 2030 · 1 day left
```
