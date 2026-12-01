# Novo Productions — System Functionality, Internal Architecture & Security

## 1. Project Overview

Novo Productions is an integrated media agency website and business-management platform.

It combines three main components:

1. **Customer Website:** Allows visitors and customers to explore creative services, products, pricing, submit orders, and contact the business.
2. **Admin Portal:** Provides authorized employees with tools to manage business operations.
3. **Backend and Database:** Processes requests, manages business logic, authenticates employees, and stores shared application data.

These components operate together as one application rather than as separate, disconnected systems.

## 2. Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript |
| Styling | Tailwind CSS |
| Animations | Motion |
| Development Server | Vite |
| Backend Runtime | Node.js |
| Backend Framework | Express |
| Database | SQLite |
| Charts | D3 |
| PDF Generation | jsPDF |
| Package Management | npm / Bun |
| External Services | Firebase, Google services, EmailJS, Web3Forms, WhatsApp |

External services are available according to their actual implementation, credentials, and configuration.

## 3. Overall System Architecture

The application follows a client-server architecture.

The frontend runs in the visitor's browser, while the backend runs as a separate server-side process.

```text
       CUSTOMER / EMPLOYEE
               |
               v
        Browser Interface
               |
       -------------------
       |                 |
       v                 v
 Customer Website     Admin Portal
       |                 |
       -------- API ------
               |
               v
       Node.js + Express
          Backend
               |
       -------------------
       |        |        |
       v        v        v
 Authentication Business External
 & Permissions  Logic    Services
       |        |
       ---------
          |
          v
      SQLite Database
      data/novostore.db
```

### Main working principle

- React displays the interface.
- TypeScript supports application development and type checking.
- The frontend communicates with the backend through API requests.
- Express receives and processes those requests.
- Backend logic validates information and performs the required operations.
- SQLite stores and retrieves application records.
- The backend sends responses to the frontend.
- The frontend updates the displayed information.

The browser does not need direct access to the database file or private backend source code.

## 4. Frontend Functionality

The frontend is divided into two main environments.

### A. Customer Website

Customers can:

- Browse creative services and products.
- Explore categories and product details.
- View product codes and prices.
- Calculate estimated service costs.
- Add products and services to their cart.
- Modify quantities and review orders.
- Submit orders and inquiries.
- Access available customer account features.
- Track available order information.
- Submit support requests.
- Contact Novo Productions.

### B. Admin Portal

The Admin Portal is a protected administrative interface, accessed through the `/admin` route.

Its modules include:

- Dashboard and Analytics
- Employee Management
- Roles and Permissions
- Product and Catalogue Management
- Inventory Management
- Order Management
- Customer Management
- Novo Invoice Studio
- Support Ticket Management
- Marketing Management
- Payments and Financial Records
- Shipping and Fulfilment
- Workspace Profile and Settings
- Audit Logs
- Attendance and related employee operations, where implemented

Employees can access only the operations permitted by their assigned roles.

## 5. API Communication and Request Processing

The API layer connects the frontend with the backend.

A typical operation follows this sequence:

1. A customer or employee performs an action.
2. The frontend collects the required information.
3. An API request is sent to the Express server.
4. The backend receives the request.
5. Relevant middleware validates the request and checks authentication or permissions.
6. The business logic processes the operation.
7. The database is accessed if required.
8. The backend returns a response.
9. The frontend updates the interface.

Important business information, such as prices, permissions, inventory, and order status, must be validated on the server rather than trusted from the browser.

## 6. Backend Functionality

The backend uses Node.js and Express.

It handles:

- API routing and request processing.
- Customer and employee authentication.
- Role-based permission checks.
- Product and service information.
- Pricing calculations.
- Cart and order processing.
- Inventory operations.
- Invoice generation and storage.
- Customer records.
- Support tickets.
- Financial and operational records.
- Audit logging.
- External service communication.

The backend is responsible for enforcing application rules and maintaining consistency between different modules.

## 7. Database and Data Management

The application uses SQLite as its central relational database.

The database file is identified as:

`data/novostore.db`

It stores application information such as:

- Customer accounts and profiles.
- Employee records.
- Roles and permissions.
- Products and product codes.
- Categories and pricing.
- Inventory records.
- Orders and order items.
- Invoice records and line items.
- Payment records.
- Support tickets.
- Attendance and employee activity.
- Administrative audit logs.
- Authentication sessions.

### Database operation flow

1. The backend receives a request.
2. The input is validated.
3. The relevant database query or transaction is executed.
4. The database returns the result.
5. The backend processes the result.
6. The frontend receives the response.

Prepared SQL statements, database transactions, and consistency checks help protect database operations.

## 8. Employee Authentication and Access Control

The Admin Portal uses employee authentication.

The general login process is:

1. An employee enters their Employee Code and password.
2. The frontend submits the credentials to the authentication API.
3. The backend retrieves the relevant employee record.
4. The submitted password is checked against its stored password hash.
5. The employee's active status is checked.
6. A successful login establishes an authenticated session.
7. The browser receives the session using the configured session mechanism.
8. Subsequent administrative requests are checked against that session.

### Role-Based Access Control

The system uses RBAC to restrict administrative operations.

For example, an employee may be allowed to manage orders without being allowed to manage employee accounts or financial records.

The backend must enforce these permissions. Hiding buttons in the frontend is not sufficient security.

Other reported security mechanisms include:

- Login attempt rate limiting.
- Account lockout.
- Session expiry and revocation.
- Audit logging.
- Optional two-step verification, where configured.

## 9. Product, Catalogue and Pricing Workflow

The catalogue system manages the products and creative services available on the public website.

Catalogue information includes:

- Product or service name.
- Product code.
- Category.
- Description.
- Price.
- Availability.
- Images and other attributes.

Authorized employees can manage catalogue records through the Admin Portal.

### Photo Editing Pricing

Photo Editing follows a batch-based pricing model.

| Image Count | Units | Total Price |
|---|---:|---:|
| 1–4 | 1 | ₹50 |
| 5–8 | 2 | ₹100 |
| 9–12 | 3 | ₹150 |
| 13–16 | 4 | ₹200 |

Calculation:

```javascript
units = Math.ceil(imageCount / 4);
totalPrice = units * 50;
```

The actual image count and calculated units must be stored separately.

The backend must recalculate the amount to prevent customers from manipulating prices through browser requests.

The same pricing rule should be applied consistently across:

- Service details.
- Cart.
- Checkout.
- Order records.
- Admin Portal.
- Novo Invoice Studio.

## 10. Cart, Checkout and Order Processing

The customer selects products or services and adds them to the cart.

The process works as follows:

1. The customer selects an item.
2. The frontend collects its quantity and service-specific information.
3. The cart displays selected items and estimated costs.
4. The customer reviews the order.
5. Checkout information is submitted to the backend.
6. The backend validates the items, quantities, prices, and other requirements.
7. The order is created and stored.
8. The frontend displays the result.
9. Authorized employees can access and manage the order through the Admin Portal.

Order status changes and inventory adjustments must be controlled by backend logic.

### Payment Verification

A successful order submission must not automatically be treated as a successful payment.

Payment status should represent an actual verified payment event.

If a payment gateway is not connected, an order should remain unpaid or pending until the payment is independently verified and recorded by an authorized process.

A payment-success message from the frontend alone is not proof that money was received.

**Reported code-review finding:** An earlier review indicated that the checkout code could mark orders as paid without a confirmed payment transaction and that no connected payment gateway had been identified. This requires verification in the current source code before deployment.

## 11. Novo Invoice Studio

Novo Invoice Studio is the integrated billing and invoice-generation module inside the Admin Portal.

Its functionality includes:

- Invoice creation.
- Customer information.
- Product-code lookup.
- Invoice line items.
- Quantity and pricing.
- Discounts and applicable GST.
- Payment records and payment status.
- Novo Points, where implemented.
- Invoice preview.
- Printing and PDF generation.
- Invoice history.

### Invoice workflow

1. An authorized employee opens Novo Invoice Studio.
2. Customer information is entered or retrieved.
3. Products or services are selected.
4. Catalogue information is retrieved.
5. Quantities and prices are calculated.
6. Discounts and applicable taxes are validated.
7. The invoice preview is displayed.
8. The invoice and its related records are saved in the central database.
9. The employee can retrieve the invoice later.
10. The invoice can be printed or generated as a PDF.

Invoice records must not depend solely on browser storage.

## 12. Inventory, Customers and Support

### Inventory Management

The inventory system manages stock information for applicable products.

Operations include:

- Viewing stock quantities.
- Updating inventory.
- Recording adjustments.
- Monitoring low-stock products.
- Associating stock changes with orders.
- Restoring stock when eligible orders are cancelled.

Database transactions and consistency checks help prevent duplicate or conflicting stock updates.

### Customer Management

Authorized employees can access and manage available customer records and related business information.

### Support Management

The support workflow is:

1. A customer submits a support request.
2. The backend validates and stores the request.
3. The ticket becomes available in the Admin Portal.
4. An authorized employee reviews and updates it.
5. The updated status or response is stored.
6. Relevant information is displayed through the customer-facing interface.

## 13. External Service Integrations

The project includes integrations or integration points involving:

- Firebase.
- Google Drive.
- Gmail.
- Google Calendar.
- Google Docs.
- EmailJS.
- Web3Forms.
- WhatsApp.

These services support different external operations, depending on the actual implementation.

Their functionality depends on API credentials, permissions, configuration, and service availability.

Private credentials must remain on the server or in the appropriate secure configuration system. They should not be exposed in frontend code or public files.

## 14. Application Execution and Server Modes

The website uses a server-side application process.

The frontend runs in the visitor's browser, but the backend runs on the machine or hosting environment where the application server is started.

### Development Mode

During development, the application may be started using:

```bash
npm run dev
```

Vite provides development functionality, including hot module replacement (HMR).

Development mode is intended for development and debugging, not automatically for public production hosting.

Development servers may expose additional files or development endpoints depending on their configuration.

### Production Mode

A production deployment should use a built frontend and a properly configured production server.

The general workflow is:

```bash
npm run build
```

Then start the production server using the project's actual production startup command.

For a Windows Command Prompt environment, setting the environment variable for a test launch may look like:

```cmd
set NODE_ENV=production
npx tsx server.ts
```

**Important:** This command is appropriate only if the project's `server.ts` is designed to serve the production build and the required dependencies are installed. The actual startup script and server configuration must be checked before using it.

The `.exe` launcher must also be checked. If it starts the application using development mode, changing the manual startup command will not automatically fix the executable.

The launcher should use the correct production startup process and should not expose development-only functionality.

## 15. Public File Access and Sensitive Data Protection

One important security consideration is the difference between public website files and private server-side files.

Files placed in a publicly served directory, such as Vite's or Express's configured `public` directory, may be accessible directly through a URL.

Therefore:

- Private database files must never be placed in a publicly served directory.
- Backend source code must not be exposed as static website content.
- Environment files must not be publicly accessible.
- Passwords, API keys, and session secrets must not be included in public frontend bundles.
- Private invoices and customer documents must require appropriate authorization.
- Public assets should contain only files intended for public access.

### Reported exposure checks

The following URLs were suggested as checks for the local development server:

```text
http://localhost:3000/server/db/seed.ts
http://localhost:3000/data/novostore.db
```

Expected result: neither URL should expose private backend source code or download the private database.

These are example checks based on the reported project paths. A failed request does not, by itself, prove that the entire application is secure. Other routes, static directories, source maps, and server configuration must also be examined.

## 16. Security Configuration and Deployment Requirements

Before public deployment, the following areas must be checked.

### A. Session Secret

The application should use a long, randomly generated session secret supplied through a secure environment configuration.

Example variable name:

```env
SESSION_SECRET=your-long-random-secret
```

The example is a placeholder, not a real secret.

The actual secret must:

- Be unpredictable.
- Remain private.
- Not be committed to GitHub.
- Not be included in the frontend.
- Be changed if it has been exposed.

### B. Default Credentials

Default employee passwords or fallback passwords must not remain in production code.

Employees should use individually assigned credentials, and any previously exposed default credentials must be changed.

### C. HTTPS

Public deployment should use HTTPS to protect information exchanged between the browser and server.

### D. Database Backups

The SQLite database must have a reliable backup and recovery process.

Backups should be stored securely and should not be downloadable through public website URLs.

### E. Firewall and Network Access

Firewall rules can restrict network connections, but they do not replace application-level security.

A firewall alone cannot prevent a publicly accessible server from serving a private file if its application configuration exposes that file.

### F. Production Verification

Before sharing a public link:

- Verify the production startup command.
- Verify the `.exe` launcher.
- Test private-file access.
- Check public asset directories.
- Confirm HTTPS.
- Verify authentication and permissions.
- Test payment status handling.
- Test database backups and restoration.
- Review server logs and exposed endpoints.

## 17. Security and Reliability Mechanisms

Previously reported implementation safeguards include:

- Password hashing.
- Signed employee sessions.
- Session expiry and revocation.
- Server-side RBAC.
- Login rate limiting.
- Account lockout.
- Request validation.
- Prepared SQL statements.
- Database transactions.
- Optimistic locking for selected records.
- Audit logging.
- Safe media URL validation.
- Sandboxed invoice rendering.

These are reported implementation details and should be checked against the current code before being described as fully verified security guarantees.

## 18. Reporting and PDF Generation

The system includes reporting and PDF-generation functionality.

Reports should retrieve their information from the relevant database records and display accurate, current information.

Where product catalogue information is relevant, reports should include:

- Product names.
- Product codes.
- Relevant categories.
- Applicable quantities.
- Pricing information.
- Other requested product attributes.

Newly created products and newly generated product codes should also appear in the appropriate reports.

For the pending PDF-related work, the relevant Tasks 5–7 in the project's instructions file should be followed. The reporting implementation must be checked against those requirements rather than assuming the existing PDF output already covers them.

## 19. Performance and Reliability

The application uses reusable frontend components and backend APIs to keep functionality organized.

Other relevant mechanisms include:

- Centralized API communication.
- Shared authentication state.
- Request deduplication where appropriate.
- Pagination.
- Efficient database queries.
- Controlled error handling.
- Database transactions.
- Production build optimization.

Actual performance, scalability, and concurrent-user capacity must be established through testing under realistic conditions.

## 20. Complete Operational Workflow

```text
                 CUSTOMER
                    |
                    v
             Browse Website
                    |
                    v
           Select Products/Services
                    |
                    v
             Cart and Checkout
                    |
                    v
            Backend Validation
                    |
                    v
             SQLite Database
                    |
                    v
               ADMIN PORTAL
                    |
          ----------------------
          |         |          |
          v         v          v
        Orders   Customers   Inventory
          |         |          |
          ----------------------
                    |
                    v
             Novo Invoice Studio
                    |
                    v
          Invoice and Payment Records
                    |
                    v
           Reports and PDF Output
                    |
                    v
          Customer Communication
```

Employee authentication and permission checks apply to protected administrative operations. External services are used where configured.

## 21. Main Design Principle

Novo Productions is one integrated website and business-management platform.

Its customer website, Admin Portal, backend, authentication system, database, reporting functionality, and configured external integrations work together through a shared application architecture.

The customer website handles public interactions. The Admin Portal supports internal operations. The backend processes requests and enforces business rules. The database maintains the application's shared records.

The application must be launched and deployed in a configuration that protects private backend files, database records, credentials, and administrative operations.
