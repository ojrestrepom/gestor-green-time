REVOKE ALL ON SCHEMA public, drizzle FROM PUBLIC, green_time_prod_app;
GRANT USAGE ON SCHEMA public TO green_time_prod_app;
REVOKE ALL ON ALL TABLES IN SCHEMA public, drizzle FROM PUBLIC, green_time_prod_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public, drizzle FROM PUBLIC, green_time_prod_app;
GRANT SELECT ON permissions TO green_time_prod_app;
GRANT SELECT, INSERT ON audit_logs, product_codes TO green_time_prod_app;
GRANT SELECT, INSERT, UPDATE ON users, accounts, roles, products, product_boms,
  units_of_measure, currencies, warehouses, warehouse_locations, product_categories,
  supplier_categories, expense_categories TO green_time_prod_app;
GRANT SELECT, INSERT, DELETE ON user_roles, role_permissions TO green_time_prod_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions, verifications, rate_limits, product_specifications,
  product_files, product_bom_items TO green_time_prod_app;
GRANT USAGE ON SEQUENCE product_code_seq TO green_time_prod_app;
