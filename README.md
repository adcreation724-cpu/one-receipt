# One Receipt

An agent queues a weekly report. The outbox commits the write, but the agent never receives the reply. What should happen when it retries?

**[Run the interactive demo](https://adcreation724-cpu.github.io/one-receipt/approval.html)** · [Project notes](https://adcreation724-cpu.github.io/one-receipt/)

Choose **Approve & run**, then **Retry again**. Watch the attempt count rise while the receipt ID and queue length stay the same. Switch to **Outbox changed** to try sending the same job somewhere else.

## The rule

Check permission on every attempt, even when the requested receipt already exists. Compare the full request with the approved action before looking up its ID. If the same authorized action has a receipt, return it. Otherwise, queue it once and record the receipt.

| Scenario | Result | Jobs in outbox |
| --- | --- | ---: |
| Lost reply and identical retries | Original receipt returned | 1 |
| Outbox changed after the write | Retry blocked | 1 |
| Five-minute approval expired | Retry blocked | 1 |
| Access revoked after the write | Receipt withheld | 1 |
| No approval at any point | First request blocked | 0 |

## Reproduce the checks

Open `approval.html` in any modern browser and choose **Run all 5 checks**. No installation, account or API key is required.

For the additional boundary cases, use Node 20 or newer in this folder.

```sh
node --test approval.test.mjs
```

The tests exercise the logic in the demo itself, including 100 sequential retries, the exact expiration second and five mutations of a request before and after the first write.

## Limits and next steps

The simulation uses an in-memory outbox, a simulated clock and fictional requests. Reloading the page clears the simulation. It demonstrates sequential retries in one tab. A service handling concurrent workers would need durable, atomic storage for the job and receipt plus server-side authorization.

I’d use Grok Build to propose failure sequences and turn them into regression tests. The experiment would compare those sequences with independently written expectations. The current demo has no model integration.
