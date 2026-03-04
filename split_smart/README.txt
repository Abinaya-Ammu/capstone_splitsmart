BACKEND — replace 2 files then RESTART:

  backend/controller/ChatController.java  →  src/.../controller/
  backend/entity/ChatMessage.java         →  src/.../entity/

MUST RESTART: Ctrl+C → mvn spring-boot:run

After restart, check the backend console when you send a chat.
The error message will now print exactly what is failing.
