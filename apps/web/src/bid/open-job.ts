import type { Job } from '@tender/contract';

export function isOpenJob<Work extends Pick<Job, 'state'>>(job: Work | null): job is Work {
  return job !== null && job.state !== 'done' && job.state !== 'failed';
}
