## Repeat scans and checkout
Search: already checked in, second scan, rescan, duplicate attendance, clock out, check out, scanned twice, wait five minutes
Source: server/src/routes/attendance.js — automatic mark route
Your first accepted scan opens the daily record. Scanning again within 30 seconds returns the original check-in. After that, a scan before five minutes have passed reports “already checked in.” To check out, scan again at least five minutes after your arrival. Waiting by itself does not record a departure.

## Location and work area
Search: gps, outside office, out of range, radius, geofence, location blocked, too far away, position permission
Source: server/src/utils/location.js — evaluateGeofenceLocation
If a work area is configured, allow location access and check that you are within its radius. Your assigned work area takes priority over the office location. The default radius is 1,000 metres, and an administrator can configure it. If the kiosk reports the wrong site, ask the administrator to check the assigned coordinates.

## Late arrivals
Search: tardy, marked late, lateness, on time, shift start, grace period, cutoff
Source: server/src/routes/attendance.js — late threshold selection; server/src/utils/time.js — isLate
A check-in is late when its time in minutes is later than the applicable late threshold. The employee threshold takes priority over the office default. For example, with a 09:45 threshold, 09:45 is on time and 09:46 is late. Ask your administrator which threshold is assigned to your shift.

## Unrecognised faces
Search: face not recognized, face not recognised, unknown face, no match, facial recognition failed, cannot identify
Source: client/src/services/faceRecognition.js — matchDescriptor
The scanner compares your face descriptor with active enrolled profiles and selects the nearest one. If the distance exceeds the configured threshold, it returns no match. Face the camera with even lighting and try again. If it persists, ask the administrator to check that your profile is active and enrolled.

## Face enrolment
Search: enroll, enrol, register my face, registration, duplicate face, biometric setup, re-register
Source: server/src/routes/face.js — register; client/src/pages/FaceRegistration.jsx
An administrator can open Face Registration, select an existing employee or create a new profile, and capture the face. The registration route compares the descriptor with those of other employees. A distance below 0.38 flags a possible duplicate. Check the profile selection before repeating enrolment.

## Daily and monthly reports
Search: export, csv, print, roster, download report, monthly summary, daily report
Source: client/src/pages/Reports.jsx — Reports and Analytics
An administrator can open Reports & Analytics, choose the daily roster or monthly aggregate, select the date or month, and use Download CSV or Print Report. Use the daily roster to investigate a particular day and the monthly aggregate to review totals.
