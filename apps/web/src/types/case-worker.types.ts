export interface CaseWorkerInput {
  employeeNumber: string;
  name: string;
  email: string;
  phoneNumber: string;
  isSuperUser: boolean;
}

export type CaseWorkerUpdateInput = Pick<
  CaseWorkerInput,
  'phoneNumber' | 'isSuperUser'
> &
  Partial<Pick<CaseWorkerInput, 'name' | 'email'>>;

export type CaseWorker = CaseWorkerInput & {
  municipalityId: number;
  identityManaged?: boolean;
};
