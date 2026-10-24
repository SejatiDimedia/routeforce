# RouteForce: Field Sales & Distribution Automation for Fast-Moving Consumer Goods

A unified operational platform for FMCG distributors and principals to manage sales routes, capture orders offline, and coordinate warehouse stock reservations with precision.

## Background

Consumer goods distribution operations deploying dozens to hundreds of field sales reps face persistent bottlenecks:

- Unstable or absent cellular networks in many store locations (traditional markets, remote routes) prevent sales reps from capturing orders on the spot, delaying daily workflows.
- Warehouse stock levels are disconnected across concurrent sales reps, leading to accidental overselling where out-of-stock items are promised to retailers.
- Store visit authenticity cannot be verified objectively, leaving supervisors uncertain whether visits happened on-site or were logged remotely.
- Manual end-of-day reconciliation across dozens of field reps takes hours and risks data conflicts when offline backlogs sync all at once.
- Running heavy territory analytics against primary transactional databases degrades application response times during peak business hours.

## Goal

- Keep visit logging and store order entry running smoothly even when internet connectivity drops completely.
- Lock warehouse inventory automatically upon order intake to eliminate duplicate commitments.
- Verify the physical presence of sales reps at partner stores through automated GPS radius checks.
- Minimize bad debt risk by evaluating store payment histories and remaining credit limits before orders are approved.
- Enforce tiered order authorization based on financial thresholds to safeguard business governance.
- Deliver real-time territory sales analytics without slowing down daily transaction throughput.

## Solution

- **Offline Order Taking & Visit Tracking**: Sales reps can browse product catalogs, place orders, and check in at stores even with zero connectivity. Data stays safe on the device and syncs automatically the moment a connection is restored.
- **Automated Stock Reservations to Prevent Overselling**: Incoming orders automatically place a time-bound reservation on warehouse stock, eliminating situations where the same items are promised to multiple stores.
- **Location Radius Verification for Physical Store Visits**: Check-in coordinates are audited automatically against registered store locations, accurately identifying visits recorded outside designated store radiuses.
- **Automated Store Credit & Payment History Screening**: Incoming orders are screened against store credit limits and past-due payment histories before routing for approval, helping prevent bad debt upfront.
- **Flexible Tiered Approvals Based on Order Value**: Smaller orders confirm automatically, medium orders route to area supervisors, and high-value orders trigger multi-tier authorization up to the distributor owner.
- **Background Invoice & Delivery Order Generation**: Tax invoices and delivery orders generate asynchronously in the background once approved, triggering instant transaction digests across WhatsApp, email, or Telegram without slowing down the application.
- **Dedicated Territory Analytics Without Transaction Overhead**: Operations and management monitor sales figures, route compliance, and territory KPIs on a dedicated analytics model without adding load to the transactional database.

## Results

- **Zero Over-Allocation Under Concurrent Contention**: In stress tests simulating inventory races (100 simultaneous requests competing for 10 units), the system confirmed exactly 10 orders and rejected 90 with insufficient stock, recording zero unexpected errors.
- **Resilient Mass Offline Batch Synchronization**: Store-and-forward batch sync handled concurrent payloads across sales devices with a verified test success rate above 98% and p95 latency under 800ms.
- **Non-Blocking Document Processing**: Legal PDF invoices and delivery orders generate entirely in the background, keeping order approval response times instant.
- **Accurate Store Visit Distance Auditing**: Distance between arrival coordinates and registered store locations is computed deterministically, flagging visits made outside designated store zones.

## Tech

Go, Python, TypeScript (NestJS & React), PostgreSQL, MongoDB, Redis, RabbitMQ, and Docker.

## Project Consultation

Let's discuss how field sales automation, offline-first architectures, and high-concurrency order systems can streamline your distribution business.
