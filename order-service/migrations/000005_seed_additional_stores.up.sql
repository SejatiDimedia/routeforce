INSERT INTO store (id, territory_id, assigned_sales_rep_id, name, address, latitude, longitude, credit_limit)
VALUES 
    ('c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a35', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'Toko Sinar Jaya', 'Jl. Antapani No. 45, Bandung', -6.9147, 107.6543, 40000000),
    ('c3eebc99-9c0b-4ef8-bb6d-6bb9bd380a36', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'Toko Sumber Rejeki', 'Jl. A. Yani No. 120, Bandung', -6.9175, 107.6321, 25000000)
ON CONFLICT (id) DO NOTHING;
