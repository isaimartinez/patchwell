# The query, plus one line: PHP keeps its connection to PostgreSQL after each request.
FROM pwbench-query
USER root
RUN sed -i "s/'search_path' => 'public',/&\n            'options' => [PDO::ATTR_PERSISTENT => true],/" config/database.php \
    && grep -c ATTR_PERSISTENT config/database.php
USER www-data
