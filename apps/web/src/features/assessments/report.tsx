'use client';

import { Severity, type AssessmentReport } from '@sentineldesk/contracts';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { BackLink } from '@/components/back-link';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PageMissing } from '@/components/page-missing';
import { PageTitle } from '@/components/page-title';
import { SeverityName } from '@/components/severity';
import { Button } from '@/components/ui/button';
import { dayText } from '@/lib/days';
import { fullMoment } from '@/lib/format';
import { assessmentPath } from '@/lib/paths';
import { useTabTitle } from '@/lib/use-tab-title';
import { assessmentStatusName, findingStatus, sd } from '@/lib/words';
import { EvidenceLink } from '../findings/evidence';
import { reportQuery } from '../findings/queries';
import { Records } from '../findings/records';
import { useOrganization } from '../shell/organization';
import { organizationQuery } from '../shell/queries';

/** Made for paper too: globals.css turns the colors around when it is printed. */
export function Report() {
  const { slug: org } = useOrganization();
  const { id } = useParams<{ id: string }>();
  const report = useQuery(reportQuery(org, id));
  const organization = useQuery(organizationQuery(org));
  const { data } = report;
  const timeZone = organization.data?.timeZone;
  const error = report.error ?? (timeZone ? null : organization.error);
  useTabTitle(data && `Report on ${data.assessment.name}`);

  if (report.error?.status === 404) return <PageMissing />;
  return (
    <div className="grid max-w-4xl grid-cols-1 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <BackLink href={assessmentPath(org, id)}>Back to the assessment</BackLink>
        {data && timeZone && (
          <Button onClick={() => window.print()}>
            <Printer aria-hidden="true" className="size-5" />
            Print or save as PDF
          </Button>
        )}
      </div>
      {data && timeZone ? (
        <LoadedReport report={data} timeZone={timeZone} />
      ) : (
        <>
          <PageTitle className="sr-only">Report</PageTitle>
          {error ? (
            <LoadProblem
              failure={error}
              retry={() => {
                void report.refetch();
                void organization.refetch();
              }}
            />
          ) : (
            <Loading what="Preparing the report" />
          )}
        </>
      )}
    </div>
  );
}

function LoadedReport({ report, timeZone }: { report: AssessmentReport; timeZone: string }) {
  const { name: organization } = useOrganization();
  const { assessment, numbers, findings } = report;
  const time = (iso: string) => fullMoment(iso, timeZone);
  return (
    <article className="grid grid-cols-1 gap-8">
      <header className="grid gap-2">
        <p className="text-soft">Security assessment report, {organization}</p>
        <PageTitle className="wrap-anywhere">{assessment.name}</PageTitle>
        <p className="text-sm text-soft">
          Made by {report.generatedBy} on {time(report.generatedAt)}, {timeZone} time. It contains
          only what is recorded in SentinelDesk.
        </p>
      </header>

      <Part title="Assessment">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 print:grid-cols-2">
          <Fact name="Status">{assessmentStatusName[assessment.status]}</Fact>
          <Fact name="Dates">
            {dayText(assessment.startsOn, NaN)} to {dayText(assessment.endsOn, NaN)}
          </Fact>
          <Fact name="Authorized by">{assessment.authorizedBy || 'Not written down'}</Fact>
          <Fact name="Took part">
            {assessment.participants.map(({ name }) => name).join(', ') || 'Nobody'}
          </Fact>
          <Fact name="Systems">
            {assessment.systems.map(({ name }) => name).join(', ') || 'None'}
          </Fact>
          {assessment.authorizationNote && (
            <Fact name="About the authorization">{assessment.authorizationNote}</Fact>
          )}
          <Fact name="Scope" wide>
            {assessment.scope || 'Not written down'}
          </Fact>
        </dl>
      </Part>

      <Part title="Result">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4 print:grid-cols-4">
          <Fact name="Findings">{numbers.total}</Fact>
          <Fact name="Open">{numbers.open}</Fact>
          <Fact name="Fixed and retested">{numbers.fixed}</Fact>
          <Fact name="Closed without a fix">{numbers.closedWithoutFix}</Fact>
        </dl>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-field text-sm text-soft">
              <th scope="col" className="py-2 font-medium">
                Severity
              </th>
              <th scope="col" className="py-2 font-medium">
                Open
              </th>
              <th scope="col" className="py-2 font-medium">
                All
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {Severity.options.map((severity) => (
              <tr key={severity} className="border-b border-line">
                <th scope="row" className="py-2">
                  <SeverityName severity={severity} />
                </th>
                <td className="py-2">{numbers.bySeverity[severity].open}</td>
                <td className="py-2">{numbers.bySeverity[severity].total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Part>

      <Part title="Findings">
        {findings.length ? (
          findings.map((finding) => (
            <section
              key={finding.number}
              aria-labelledby={sd(finding.number)}
              className="grid gap-4 border-t border-field pt-5"
            >
              <div className="grid gap-1 break-after-avoid">
                <p className="flex flex-wrap gap-x-4">
                  <SeverityName severity={finding.severity} />
                  <span className="text-soft">{sd(finding.number)}</span>
                </p>
                <h3
                  id={sd(finding.number)}
                  className="font-head text-xl font-semibold wrap-anywhere"
                >
                  {finding.title}
                </h3>
              </div>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4 print:grid-cols-4">
                <Fact name="Status">{findingStatus(finding)}</Fact>
                <Fact name="System">{finding.system.name}</Fact>
                <Fact name="Owner">{finding.owner.name}</Fact>
                <Fact name="Due">{dayText(finding.dueOn, NaN)}</Fact>
                {finding.asvsRef && <Fact name="ASVS 5.0">{finding.asvsRef}</Fact>}
                {finding.task && <Fact name="Fixed by the task">{finding.task.title}</Fact>}
              </dl>
              {finding.description && <Said name="Description">{finding.description}</Said>}
              {finding.fix && <Said name="How to fix it">{finding.fix}</Said>}
              <div className="grid gap-2">
                <h4 className="text-sm text-soft">Retests and decisions</h4>
                <Records finding={finding} time={time} />
              </div>
              {Boolean(finding.evidence?.length) && (
                <div className="grid gap-2">
                  <h4 className="text-sm text-soft">Evidence</h4>
                  <ul className="grid gap-2 wrap-anywhere">
                    {finding.evidence?.map((piece) => (
                      <li key={piece.id}>
                        <span className="block font-medium">{piece.label}</span>
                        {piece.url && <EvidenceLink url={piece.url} />}
                        {piece.note && (
                          <span className="block whitespace-pre-line">{piece.note}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ))
        ) : (
          <p>No findings are recorded.</p>
        )}
      </Part>
    </article>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid grid-cols-1 gap-5">
      <h2 className="text-xl break-after-avoid">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ name, wide, children }: { name: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? 'col-span-full min-w-0' : 'min-w-0'}>
      <dt className="text-sm text-soft">{name}</dt>
      <dd className="font-medium wrap-anywhere whitespace-pre-line">{children}</dd>
    </div>
  );
}

function Said({ name, children }: { name: string; children: string }) {
  return (
    <div>
      <h4 className="text-sm text-soft">{name}</h4>
      <p className="wrap-anywhere whitespace-pre-line">{children}</p>
    </div>
  );
}
