# Express + Prisma with SSH Tunneling

Express 서버와 Prisma ORM을 사용하여 SSH 터널링을 통해 원격 데이터베이스에 안전하게 연결하는 프로젝트입니다.

## SSH 터널링 프로세스

### 1. 연결 구조
```
로컬 애플리케이션 (Express + Prisma)
        ↓
localhost:5432
        ↓
SSH 터널 (로컬 포트 포워딩)
        ↓
EC2 인스턴스 (Bastion Host)
        ↓
RDS PostgreSQL (Private Subnet)
```

### 2. 작동 방식

#### 2.1 SSH 연결 수립
1. 애플리케이션이 시작되면 `ssh-tunnel.ts`가 실행됩니다
2. EC2 인스턴스에 SSH 연결을 생성합니다 (포트 22 사용)
3. SSH 키 파일(`.pem`)로 인증합니다

#### 2.2 포트 포워딩 설정

**포트 포워딩이란?**
- 한 네트워크 포트의 트래픽을 다른 네트워크 포트로 전달하는 기술입니다
- SSH 터널링에서는 로컬 포트를 원격 서버의 포트로 매핑합니다
- 마치 로컬에 데이터베이스가 있는 것처럼 접근할 수 있게 해줍니다

**실제 구현 과정:**
1. **로컬 TCP 서버 생성**
   - `net.createServer()`로 localhost:5432에 서버를 생성합니다
   - 이 포트는 Prisma가 데이터베이스로 인식하는 진입점입니다

2. **연결 요청 처리**
   - Prisma가 localhost:5432로 연결을 시도하면
   - TCP 서버가 이 연결을 받아들입니다
   - 각 연결마다 새로운 소켓(socket)이 생성됩니다

3. **SSH 터널을 통한 전달**
   - `ssh.forwardOut()`을 사용해 SSH 채널을 생성합니다
   - 로컬 소켓과 SSH 스트림을 파이프(`pipe()`)로 연결합니다
   - 양방향 통신: `socket → SSH stream → RDS` 및 `RDS → SSH stream → socket`

4. **데이터 흐름**
   ```
   Prisma 쿼리 → localhost:5432 → SSH 터널 → EC2 → RDS:5432
                                                ↓
   Prisma 결과 ← localhost:5432 ← SSH 터널 ← EC2 ← RDS 응답
   ```

**코드에서의 동작:**
```javascript
// 로컬 서버가 연결을 받으면
net.createServer((sock) => {
  // SSH 터널을 통해 RDS로 포워딩
  ssh.forwardOut(
    sock.remoteAddress, sock.remotePort,  // 소스
    REMOTE_DB_HOST, REMOTE_DB_PORT        // 목적지
  ).then((stream) => {
    // 양방향 데이터 전달 설정
    sock.pipe(stream).pipe(sock);
  });
});
```

#### 2.3 Prisma 연결
1. Prisma는 `localhost:5432`로 연결을 시도합니다
2. 실제로는 SSH 터널을 통해 원격 RDS로 연결됩니다
3. 모든 데이터베이스 쿼리가 암호화된 SSH 터널을 통해 전송됩니다

### 3. 보안 이점
- **암호화**: 모든 데이터베이스 트래픽이 SSH로 암호화됩니다
- **접근 제어**: RDS를 public으로 노출시키지 않아도 됩니다
- **인증**: SSH 키 기반 인증으로 보안이 강화됩니다

## 설정 방법

### 1. 환경 변수 설정
`.env.example`을 참고하여 `.env` 파일을 생성하고 설정합니다:

```env
# 데이터베이스 URL (localhost 사용)
DATABASE_URL="postgresql://username:password@localhost:5432/dbname?schema=public"

# SSH 터널링 활성화
USE_SSH_TUNNEL="true"

# EC2 Bastion Host 정보
SSH_HOST="EC2_PUBLIC_IP"
SSH_USERNAME="ec2-user"
SSH_PRIVATE_KEY_PATH="/path/to/key.pem"

# RDS 엔드포인트
REMOTE_DB_HOST="xxx.rds.amazonaws.com"
```

### 2. 의존성 설치
```bash
npm install
```

### 3. 데이터베이스 마이그레이션
```bash
npx prisma migrate dev
```

### 4. 서버 실행
```bash
npm run dev
```

## 주요 파일

- `ssh-tunnel.ts`: SSH 터널링 로직
- `app.ts`: Express 서버 및 데이터베이스 초기화
- `schema.prisma`: Prisma 스키마 정의

## 문제 해결

### SSH 연결 실패
- SSH 키 파일 권한 확인: `chmod 400 your-key.pem`
- EC2 보안 그룹에서 SSH(22) 포트 열려있는지 확인
- EC2 인스턴스가 실행 중인지 확인

### 데이터베이스 연결 실패
- RDS 보안 그룹이 EC2에서 접근 가능한지 확인
- 데이터베이스 자격 증명이 올바른지 확인
- RDS 엔드포인트 주소가 정확한지 확인