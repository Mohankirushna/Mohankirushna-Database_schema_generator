// Curated sample schemas (Schema IR) used for the offline demo and quick-start templates.
// Each table: { id, name, x, y, columns:[{name,type,pk,nullable,unique,default,fk}] }
// Each relationship: { id, from:"table.col", to:"table.col", kind:"many-to-one"|"one-to-one"|"many-to-many" }

export const ECOMMERCE = {
  name: 'ecommerce',
  tables: [
    {
      id: 'users', name: 'users', x: 60, y: 80,
      columns: [
        { name: 'id', type: 'uuid', pk: true, nullable: false, unique: true, default: 'gen_random_uuid()' },
        { name: 'email', type: 'varchar(255)', unique: true, nullable: false },
        { name: 'name', type: 'varchar(120)', nullable: false },
        { name: 'password_hash', type: 'varchar(255)', nullable: false },
        { name: 'created_at', type: 'timestamp', nullable: false, default: 'now()' },
      ],
    },
    {
      id: 'products', name: 'products', x: 430, y: 60,
      columns: [
        { name: 'id', type: 'uuid', pk: true, nullable: false, unique: true, default: 'gen_random_uuid()' },
        { name: 'name', type: 'varchar(200)', nullable: false },
        { name: 'description', type: 'text', nullable: true },
        { name: 'price', type: 'decimal(10,2)', nullable: false },
        { name: 'stock', type: 'int', nullable: false, default: '0' },
        { name: 'created_at', type: 'timestamp', nullable: false, default: 'now()' },
      ],
    },
    {
      id: 'orders', name: 'orders', x: 60, y: 360,
      columns: [
        { name: 'id', type: 'uuid', pk: true, nullable: false, unique: true, default: 'gen_random_uuid()' },
        { name: 'user_id', type: 'uuid', nullable: false, fk: 'users.id' },
        { name: 'status', type: 'varchar(40)', nullable: false, default: "'pending'" },
        { name: 'total', type: 'decimal(10,2)', nullable: false, default: '0' },
        { name: 'created_at', type: 'timestamp', nullable: false, default: 'now()' },
      ],
    },
    {
      id: 'order_items', name: 'order_items', x: 430, y: 360,
      columns: [
        { name: 'id', type: 'uuid', pk: true, nullable: false, unique: true, default: 'gen_random_uuid()' },
        { name: 'order_id', type: 'uuid', nullable: false, fk: 'orders.id' },
        { name: 'product_id', type: 'uuid', nullable: false, fk: 'products.id' },
        { name: 'quantity', type: 'int', nullable: false, default: '1' },
        { name: 'unit_price', type: 'decimal(10,2)', nullable: false },
      ],
    },
    {
      id: 'reviews', name: 'reviews', x: 800, y: 200,
      columns: [
        { name: 'id', type: 'uuid', pk: true, nullable: false, unique: true, default: 'gen_random_uuid()' },
        { name: 'user_id', type: 'uuid', nullable: false, fk: 'users.id' },
        { name: 'product_id', type: 'uuid', nullable: false, fk: 'products.id' },
        { name: 'rating', type: 'int', nullable: false },
        { name: 'comment', type: 'text', nullable: true },
        { name: 'created_at', type: 'timestamp', nullable: false, default: 'now()' },
      ],
    },
  ],
  relationships: [
    { id: 'r1', from: 'orders.user_id', to: 'users.id', kind: 'many-to-one' },
    { id: 'r2', from: 'order_items.order_id', to: 'orders.id', kind: 'many-to-one' },
    { id: 'r3', from: 'order_items.product_id', to: 'products.id', kind: 'many-to-one' },
    { id: 'r4', from: 'reviews.user_id', to: 'users.id', kind: 'many-to-one' },
    { id: 'r5', from: 'reviews.product_id', to: 'products.id', kind: 'many-to-one' },
  ],
};

export const BLOG = {
  name: 'blog',
  tables: [
    {
      id: 'authors', name: 'authors', x: 60, y: 100,
      columns: [
        { name: 'id', type: 'uuid', pk: true, nullable: false, unique: true, default: 'gen_random_uuid()' },
        { name: 'name', type: 'varchar(120)', nullable: false },
        { name: 'email', type: 'varchar(255)', unique: true, nullable: false },
      ],
    },
    {
      id: 'posts', name: 'posts', x: 430, y: 80,
      columns: [
        { name: 'id', type: 'uuid', pk: true, nullable: false, unique: true, default: 'gen_random_uuid()' },
        { name: 'author_id', type: 'uuid', nullable: false, fk: 'authors.id' },
        { name: 'title', type: 'varchar(255)', nullable: false },
        { name: 'body', type: 'text', nullable: true },
        { name: 'published', type: 'boolean', nullable: false, default: 'false' },
        { name: 'created_at', type: 'timestamp', nullable: false, default: 'now()' },
      ],
    },
    {
      id: 'comments', name: 'comments', x: 430, y: 360,
      columns: [
        { name: 'id', type: 'uuid', pk: true, nullable: false, unique: true, default: 'gen_random_uuid()' },
        { name: 'post_id', type: 'uuid', nullable: false, fk: 'posts.id' },
        { name: 'author_id', type: 'uuid', nullable: false, fk: 'authors.id' },
        { name: 'body', type: 'text', nullable: false },
        { name: 'created_at', type: 'timestamp', nullable: false, default: 'now()' },
      ],
    },
  ],
  relationships: [
    { id: 'r1', from: 'posts.author_id', to: 'authors.id', kind: 'many-to-one' },
    { id: 'r2', from: 'comments.post_id', to: 'posts.id', kind: 'many-to-one' },
    { id: 'r3', from: 'comments.author_id', to: 'authors.id', kind: 'many-to-one' },
  ],
};

export const SAMPLES = { ecommerce: ECOMMERCE, blog: BLOG };

// Example prompts shown as quick-start chips in the UI.
export const EXAMPLE_PROMPTS = [
  'An e-commerce app where users buy products. Each order has multiple items. Users can review products.',
  'A blog where authors write posts and readers leave comments.',
  'A task manager with users, projects, and tasks. Each task belongs to a project and is assigned to a user.',
  'A SaaS app with organizations, members, subscriptions and invoices.',
];
