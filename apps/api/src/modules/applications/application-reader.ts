import type { Request } from 'express';

// TODO(auth): Replace or align these temporary identity types with the login
// branch's authenticated user and request types when that branch is integrated.
export interface ApplicationReader {
  applicantId?: string;
  employeeNumber?: string;
}

export interface AuthenticatedApplicationRequest extends Request {
  user: ApplicationReader;
}
