-- Photos for the seeded test products. Files are CC0 / public domain pictures from Wikimedia Commons,
-- stored in the project's Cloudinary account. Photos uploaded by staff are kept.
UPDATE products p
SET image_path = 'https://res.cloudinary.com/zkdcguxg/image/upload/' || photo.file
FROM (VALUES
    ('Эспрессо', 'v1798448470/coffee-mvp/demo/products/demo-espresso.jpg'),
    ('Капучино', 'v1798448473/coffee-mvp/demo/products/demo-cappuccino.jpg'),
    ('Зелёный чай', 'v1798448480/coffee-mvp/demo/products/demo-green-tea.jpg'),
    ('Лимонад', 'v1798448490/coffee-mvp/demo/products/demo-lemonade.jpg'),
    ('Круассан', 'v1798448498/coffee-mvp/demo/products/demo-croissant.jpg')
) AS photo(name, file)
WHERE p.name = photo.name
  AND p.image_path IS NULL;
