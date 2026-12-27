export const administration = {
  "users": {
    "id": "GT-004",
    "group": "Administración y seguridad",
    "title": "Crear y gestionar usuarios",
    "summary": "Cada persona debe poder acceder con su propia cuenta y con las responsabilidades que le corresponden.",
    "keywords": "alta activar correo cuenta gestión",
    "sources": [
      "RN-ADM-001",
      "RN-ADM-006",
      "RN-ADM-009",
      "RN-ADM-012"
    ],
    "related": [
      "roles",
      "sessions"
    ],
    "sections": {
      "Correo electrónico": "Identifica la cuenta al iniciar sesión. Debe ser único aunque cambien las mayúsculas. Verifica el destinatario antes de entregar el acceso.",
      "Roles asignados": "Elige al menos un rol activo al crear la cuenta. El cargo describe la función de la persona y por sí solo no concede permisos.",
      "Alta": "En Usuarios pulsa Nuevo usuario, completa nombres, apellidos y correo, comprueba los roles y pulsa Crear usuario. Entrega la contraseña temporal por un medio privado antes de cerrar el resultado.",
      "Estado de la cuenta": "Usa los filtros para localizar la cuenta y pulsa Gestionar. Revisa los roles antes de Activar usuario. Desactivar usuario conserva su historial, cierra sus sesiones e impide nuevos accesos."
    }
  },
  "roles": {
    "id": "GT-005",
    "group": "Administración y seguridad",
    "title": "Roles y permisos",
    "summary": "Un rol reúne tareas de una responsabilidad. Los permisos efectivos suman los aportes de todos los roles activos asignados.",
    "keywords": "autorizar acceso restringido delegar responsabilidades",
    "sources": [
      "RN-ADM-013",
      "RN-ADM-016",
      "RN-ADM-018",
      "RN-ADM-019"
    ],
    "related": [
      "users",
      "publishing",
      "sessions"
    ],
    "sections": {
      "Código del rol": "Es permanente. Elige una clave estable para la función, por ejemplo REVISION, y usa el nombre para explicar su propósito.",
      "Permisos asignados": "Distingue consultar, modificar y autorizar. Para preparar composiciones se necesita lectura de productos y gestión de borradores. Publicarlas requiere lectura y el permiso específico de publicación.",
      "Cómo configurarlo": "En Roles consulta el Catálogo de permisos si está disponible. En Nuevo rol registra código y nombre, revisa los permisos por módulo y guarda. Para ajustar un rol existente, usa Modificar permisos y revisa a quién afecta antes de confirmar. En Usuarios abre Gestionar y usa Modificar roles para cambiar las asignaciones. Concede solo lo necesario para cada tarea.",
      "Reglas de protección": "No puedes ampliar tu propia autoridad, delegar más de lo permitido ni dejar el sistema sin administración. Algunos roles están protegidos.",
      "¿Por qué sigue disponible una acción?": "Comprueba si otro rol activo aporta el mismo permiso. Los cambios se aplican en la siguiente solicitud. Tras guardar tu trabajo, actualiza la pantalla para renovar las opciones."
    }
  },
  "sessions": {
    "id": "GT-006",
    "group": "Administración y seguridad",
    "title": "Contraseñas y sesiones",
    "summary": "La contraseña temporal permite establecer una contraseña personal antes de acceder al espacio de trabajo.",
    "keywords": "acceso clave recuperar cerrar sesión contraseña temporal",
    "sources": [
      "RN-ADM-020", "RN-ADM-024", "RN-ADM-025", "RN-ADM-026", "RN-ADM-027",
      "RN-ADM-009",
      "RN-ADM-014"
    ],
    "related": [
      "users",
      "roles"
    ],
    "sections": {
      "Contraseña actual": "Si acabas de recibir una temporal, úsala como contraseña actual en el cambio obligatorio. La temporal vence a las 24 horas.",
      "Nueva contraseña": "Usa entre 15 y 128 caracteres. Elige una frase privada y diferente de la anterior. Repítela exactamente en la confirmación.",
      "Revocar sesiones": "En Usuarios abre Gestionar y elige Revocar sesiones para cerrar todos los accesos de la cuenta. Si la cuenta sigue activa podrá iniciar sesión de nuevo. Para impedirlo, desactívala.",
      "Volver a entrar": "Tras cambiar la contraseña se cierran las sesiones de la cuenta. Ingresa de nuevo con la contraseña personal. Usa Cerrar sesión al terminar, especialmente en equipos compartidos.",
      "Restablecer contraseña": "Verifica antes la identidad del solicitante. En Usuarios abre Gestionar y restablece la contraseña solo si estás autorizado. La nueva temporal se muestra una vez y se cierran las sesiones previas.",
      "¿Se perdió o venció la temporal?": "Solicita otra al responsable de usuarios. No compartas tu contraseña personal."
    }
  }
} as const;
