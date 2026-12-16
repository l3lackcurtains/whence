import { captureArtifact, expectNoDiagnostics } from '@solidjs/diagnostics';
import { render } from '@solidjs/testing-library';
import { describe, expect, test } from 'vitest';
import { LABELS } from '../labels';
import type { TrustState, VerificationReport } from '../report';
import { ReportView } from './ReportView';

function report(state: TrustState, extra: Partial<VerificationReport> = {}): VerificationReport {
  return {
    schema_version: 1,
    state,
    kind: 'media',
    signer: { name: 'C2PA Signer', key_id: '123', cert_chain: [], trusted: false, trust_anchor: null },
    timestamp: { value: '2024-08-06T21:53:37+00:00', tsa_trusted: true },
    binding: null,
    edit_chain: [
      { action: 'c2pa.opened', actor: 'C2PA Signer', tool: null, time: null, parent_hash: null },
    ],
    issues: [{ code: 'assertion.dataHash.mismatch', severity: 'error', message: 'Hashes do not match' }],
    raw: null,
    ...extra,
  };
}

describe('<ReportView />', () => {
  test('shows the verdict, signer, edit history and checks', () => {
    const { getByRole, getByText } = render(() => (
      <ReportView name="photo.jpg" report={report('verified-untrusted')} />
    ));
    expect(getByRole('heading', { level: 2 })).toHaveTextContent(LABELS['verified-untrusted'].title);
    expect(getByText(/C2PA Signer/, { selector: 'dd' })).toBeInTheDocument();
    expect(getByText('c2pa.opened')).toBeInTheDocument();
    expect(getByText('assertion.dataHash.mismatch')).toBeInTheDocument();
  });

  test('warns that manifest details cannot be relied on for tampered and invalid results', () => {
    for (const state of ['tampered', 'invalid'] as const) {
      const { queryByRole, unmount } = render(() => (
        <ReportView name="x.jpg" report={report(state)} />
      ));
      expect(queryByRole('note')).toHaveTextContent('cannot be relied on');
      unmount();
    }
    const { queryByRole } = render(() => (
      <ReportView name="x.jpg" report={report('verified-untrusted')} />
    ));
    expect(queryByRole('note')).toBeNull();
  });

  test('an unsigned result has no signer, history or checks sections', () => {
    const { queryByText } = render(() => (
      <ReportView
        name="x.jpg"
        report={report('unsigned', { signer: null, timestamp: null, edit_chain: [], issues: [] })}
      />
    ));
    expect(queryByText('Edit history')).toBeNull();
    expect(queryByText('Checks')).toBeNull();
    expect(queryByText('Signer')).toBeNull();
  });

  test('renders without reactive diagnostics', async () => {
    const { artifact } = await captureArtifact(
      () => {
        render(() => <ReportView name="x.jpg" report={report('verified-trusted')} />);
      },
      { scenario: 'report-view' },
    );
    expectNoDiagnostics(artifact);
  });

  test('a shared report is labelled as a claim and cannot be re-shared', () => {
    const { getAllByRole, getByRole, queryByRole } = render(() => (
      <ReportView name="x.jpg" report={report('verified-trusted')} shared />
    ));
    expect(getByRole('heading', { level: 2 })).toHaveTextContent('Shared report:');
    expect(getAllByRole('note')[0]).toHaveTextContent('Nothing was checked here');
    expect(queryByRole('button', { name: 'Copy link to report' })).toBeNull();
  });

  test('a locally verified report can offer a link', () => {
    const { getByRole, queryByText } = render(() => (
      <ReportView name="x.jpg" report={report('verified-untrusted')} />
    ));
    expect(getByRole('button', { name: 'Copy link to report' })).toBeInTheDocument();
    expect(queryByText('Nothing was checked here', { exact: false })).toBeNull();
  });
});
