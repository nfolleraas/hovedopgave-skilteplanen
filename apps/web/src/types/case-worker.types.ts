export interface CaseWorkerInput {
  employeeNumber: string;
  name: string;
  email: string;
  phoneNumber: string;
  isSuperUser: boolean;
}

export type CaseWorkerUpdateInput = Omit<CaseWorkerInput, 'employeeNumber'>;

export type CaseWorker = CaseWorkerInput & {
  municipalityId: number;
};
