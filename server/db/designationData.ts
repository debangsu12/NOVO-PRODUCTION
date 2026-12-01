export interface DesignationSeedRow {
  grade: string;
  gradeTitle: string;
  designationName: string;
  firstDigits: string;
  secondDigits: string;
  defaultRoleSlug: string;
  sortOrder: number;
}

export const DESIGNATION_CATALOG_SEED: DesignationSeedRow[] = [
  // Grade A — Top Executive Leadership (First 2 digits: 10)
  { grade: 'A', gradeTitle: 'Top Executive Leadership', designationName: 'Founder / Co-Founder', firstDigits: '10', secondDigits: '01', defaultRoleSlug: 'super_admin', sortOrder: 1 },
  { grade: 'A', gradeTitle: 'Top Executive Leadership', designationName: 'Chairman / Chairperson', firstDigits: '10', secondDigits: '02', defaultRoleSlug: 'super_admin', sortOrder: 2 },
  { grade: 'A', gradeTitle: 'Top Executive Leadership', designationName: 'Chief Executive Officer (CEO)', firstDigits: '10', secondDigits: '03', defaultRoleSlug: 'super_admin', sortOrder: 3 },

  // Grade B — Suite & Senior Vice Presidents (First 2 digits: 11)
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Managing Director (MD)', firstDigits: '11', secondDigits: '04', defaultRoleSlug: 'admin', sortOrder: 4 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Executive Director', firstDigits: '11', secondDigits: '05', defaultRoleSlug: 'admin', sortOrder: 5 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Chief Operating Officer (COO)', firstDigits: '11', secondDigits: '06', defaultRoleSlug: 'admin', sortOrder: 6 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Chief Technology Officer (CTO)', firstDigits: '11', secondDigits: '07', defaultRoleSlug: 'admin', sortOrder: 7 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Chief Marketing Officer (CMO)', firstDigits: '11', secondDigits: '08', defaultRoleSlug: 'marketing_manager', sortOrder: 8 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Chief Financial Officer (CFO)', firstDigits: '11', secondDigits: '09', defaultRoleSlug: 'accountant', sortOrder: 9 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Chief Product Officer (CPO)', firstDigits: '11', secondDigits: '010', defaultRoleSlug: 'catalog_manager', sortOrder: 10 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Chief Merchandising Officer', firstDigits: '11', secondDigits: '011', defaultRoleSlug: 'catalog_manager', sortOrder: 11 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Chief Supply Chain Officer (CSCO)', firstDigits: '11', secondDigits: '012', defaultRoleSlug: 'inventory_manager', sortOrder: 12 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Chief Information Security Officer (CISO)', firstDigits: '11', secondDigits: '013', defaultRoleSlug: 'super_admin', sortOrder: 13 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Chief Human Resources Officer (CHRO)', firstDigits: '11', secondDigits: '014', defaultRoleSlug: 'admin', sortOrder: 14 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Senior Vice President (SVP) of E-Commerce', firstDigits: '11', secondDigits: '015', defaultRoleSlug: 'admin', sortOrder: 15 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Vice President (VP) of Digital & Growth', firstDigits: '11', secondDigits: '016', defaultRoleSlug: 'marketing_manager', sortOrder: 16 },
  { grade: 'B', gradeTitle: 'Suite & Senior Vice Presidents', designationName: 'Vice President (VP) of Operations', firstDigits: '11', secondDigits: '017', defaultRoleSlug: 'admin', sortOrder: 17 },

  // Grade C — General Management & Directors (First 2 digits: 12)
  { grade: 'C', gradeTitle: 'General Management & Directors', designationName: 'Associate Vice President (AVP)', firstDigits: '12', secondDigits: '018', defaultRoleSlug: 'admin', sortOrder: 18 },
  { grade: 'C', gradeTitle: 'General Management & Directors', designationName: 'General Manager (GM)', firstDigits: '12', secondDigits: '019', defaultRoleSlug: 'admin', sortOrder: 19 },
  { grade: 'C', gradeTitle: 'General Management & Directors', designationName: 'Director of E-Commerce', firstDigits: '12', secondDigits: '020', defaultRoleSlug: 'admin', sortOrder: 20 },
  { grade: 'C', gradeTitle: 'General Management & Directors', designationName: 'Director of Engineering', firstDigits: '12', secondDigits: '021', defaultRoleSlug: 'admin', sortOrder: 21 },
  { grade: 'C', gradeTitle: 'General Management & Directors', designationName: 'Director of Category Management', firstDigits: '12', secondDigits: '022', defaultRoleSlug: 'catalog_manager', sortOrder: 22 },
  { grade: 'C', gradeTitle: 'General Management & Directors', designationName: 'Director of Supply Chain & Logistics', firstDigits: '12', secondDigits: '023', defaultRoleSlug: 'inventory_manager', sortOrder: 23 },
  { grade: 'C', gradeTitle: 'General Management & Directors', designationName: 'Director of Customer Experience', firstDigits: '12', secondDigits: '024', defaultRoleSlug: 'support_agent', sortOrder: 24 },
  { grade: 'C', gradeTitle: 'General Management & Directors', designationName: 'Deputy General Manager (DGM)', firstDigits: '12', secondDigits: '025', defaultRoleSlug: 'admin', sortOrder: 25 },
  { grade: 'C', gradeTitle: 'General Management & Directors', designationName: 'Assistant General Manager (AGM)', firstDigits: '12', secondDigits: '026', defaultRoleSlug: 'admin', sortOrder: 26 },
  { grade: 'C', gradeTitle: 'General Management & Directors', designationName: 'Regional Operations Head', firstDigits: '12', secondDigits: '027', defaultRoleSlug: 'order_manager', sortOrder: 27 },

  // Grade D — Department & Functional Managers (First 2 digits: 13)
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Department Manager', firstDigits: '13', secondDigits: '028', defaultRoleSlug: 'admin', sortOrder: 28 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Senior Category Manager', firstDigits: '13', secondDigits: '029', defaultRoleSlug: 'catalog_manager', sortOrder: 29 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Category Manager', firstDigits: '13', secondDigits: '030', defaultRoleSlug: 'catalog_manager', sortOrder: 30 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Senior Product Manager', firstDigits: '13', secondDigits: '031', defaultRoleSlug: 'catalog_manager', sortOrder: 31 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Product Manager', firstDigits: '13', secondDigits: '032', defaultRoleSlug: 'catalog_manager', sortOrder: 32 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'E-Commerce Store Manager', firstDigits: '13', secondDigits: '033', defaultRoleSlug: 'admin', sortOrder: 33 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Marketplace Operations Manager', firstDigits: '13', secondDigits: '034', defaultRoleSlug: 'order_manager', sortOrder: 34 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Performance Marketing Manager', firstDigits: '13', secondDigits: '035', defaultRoleSlug: 'marketing_manager', sortOrder: 35 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Brand & Social Media Manager', firstDigits: '13', secondDigits: '036', defaultRoleSlug: 'marketing_manager', sortOrder: 36 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'SEO & Content Marketing Manager', firstDigits: '13', secondDigits: '037', defaultRoleSlug: 'marketing_manager', sortOrder: 37 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'CRM & Retention Manager', firstDigits: '13', secondDigits: '038', defaultRoleSlug: 'marketing_manager', sortOrder: 38 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Affiliate & Influencer Marketing Manager', firstDigits: '13', secondDigits: '039', defaultRoleSlug: 'marketing_manager', sortOrder: 39 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Visual Merchandising Manager', firstDigits: '13', secondDigits: '040', defaultRoleSlug: 'catalog_manager', sortOrder: 40 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Key Account / Vendor Manager', firstDigits: '13', secondDigits: '041', defaultRoleSlug: 'inventory_manager', sortOrder: 41 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Procurement & Sourcing Manager', firstDigits: '13', secondDigits: '042', defaultRoleSlug: 'inventory_manager', sortOrder: 42 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Supply Chain Manager', firstDigits: '13', secondDigits: '043', defaultRoleSlug: 'inventory_manager', sortOrder: 43 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Warehouse / Fulfillment Center Manager', firstDigits: '13', secondDigits: '044', defaultRoleSlug: 'order_manager', sortOrder: 44 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Logistics & Fleet Manager', firstDigits: '13', secondDigits: '045', defaultRoleSlug: 'order_manager', sortOrder: 45 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Inventory & Demand Planning Manager', firstDigits: '13', secondDigits: '046', defaultRoleSlug: 'inventory_manager', sortOrder: 46 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Returns & Reverse Logistics Manager', firstDigits: '13', secondDigits: '047', defaultRoleSlug: 'order_manager', sortOrder: 47 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Customer Experience (CX) Manager', firstDigits: '13', secondDigits: '048', defaultRoleSlug: 'support_agent', sortOrder: 48 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Quality Assurance (QA) Manager', firstDigits: '13', secondDigits: '049', defaultRoleSlug: 'order_manager', sortOrder: 49 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'IT & Infrastructure Manager', firstDigits: '13', secondDigits: '050', defaultRoleSlug: 'admin', sortOrder: 50 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Data Analytics & BI Manager', firstDigits: '13', secondDigits: '051', defaultRoleSlug: 'accountant', sortOrder: 51 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Finance & Accounts Manager', firstDigits: '13', secondDigits: '052', defaultRoleSlug: 'accountant', sortOrder: 52 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Human Resources (HR) Manager', firstDigits: '13', secondDigits: '053', defaultRoleSlug: 'admin', sortOrder: 53 },
  { grade: 'D', gradeTitle: 'Department & Functional Managers', designationName: 'Legal & Compliance Manager', firstDigits: '13', secondDigits: '054', defaultRoleSlug: 'accountant', sortOrder: 54 },
];
