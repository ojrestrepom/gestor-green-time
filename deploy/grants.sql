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
GRANT SELECT, INSERT ON inventory_movements, inventory_initializations, inventory_movement_units,
  inventory_movement_costs, inventory_valuation_events TO green_time_prod_app;
GRANT SELECT, INSERT, UPDATE ON inventory_balances, inventory_units, inventory_serial_numbers,
  inventory_valuations TO green_time_prod_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON inventory_documents, inventory_lines, inventory_line_units,
  inventory_entry_costs TO green_time_prod_app;
GRANT USAGE ON SEQUENCE product_code_seq, inventory_ini_seq, inventory_aju_seq, inventory_tra_seq TO green_time_prod_app;
